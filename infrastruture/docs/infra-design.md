# インフラ設計

本番 (prod) のシステム構成、Terraform / Terragrunt の構成方針、デプロイとリリースの流れをまとめる。
リソースの正は `infrastruture/terraform/modules/`、Terraform の規約は [../AGENTS.md](../AGENTS.md) を参照。

## システム構成

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="nari-note-infra-dark.png">
  <img src="nari-note-infra.png" alt="nari-note 本番インフラ構成図: User から Cloudflare Workers 上の Next.js、Cloudflare プロキシを経由して EC2 上の nginx・ASP.NET Core・PostgreSQL に到達する。画像は S3 から CloudFront で配信し、EC2 は SSM・CloudWatch・デプロイ用 S3・EBS と連携する" width="100%">
</picture>

- フロントは Cloudflare Workers で動き、クライアントからの API 呼び出しは Next.js の BFF (`app/api/[...path]`) を経由してバックエンド (`API_URL`、`wrangler.toml`) へ送る
- `api.nari-note.com` は Cloudflare のプロキシ経由で EC2 の EIP に届く。nginx は Cloudflare Origin 証明書 (SSM から取得) で TLS を終端する
- バックエンド・PostgreSQL・nginx は 1 台の EC2 (Amazon Linux 2023 / arm64) に同居する。DB データは専用の EBS に置き、EC2 を作り直してもデータは残る
- PostgreSQL は異常終了すると systemd が自動で再起動する (`modules/app/server/postgresql.service.conf`、10 分間に 5 回まで)。メモリ枯渇時は postmaster を OOM Killer の対象から外し、アプリ (`nari-note-backend@`) を優先して対象にする
- SSH は開けない。運用操作は SSM (Session Manager / Run Command) で行う
- 秘匿値 (JWT・DB 接続・外部 API キー等) は SSM Parameter Store の `/<app_name>/...` に置き、Terraform で投入する
- 画像は S3 (`<app_name>-images`) に保存し、CloudFront (OAC) で配信する
- マイ定跡の研究盤が使う将棋エンジン (`nari-note-engine/`) はブラウザ内で動かし、AWS では動かさない。WebAssembly 版と評価関数は画像と同じ S3 バケット (`<app_name>-images`) の `engine/<版>/` に置き、CloudFront から配る。研究盤は COEP: require-corp でクロスオリジン分離するので、CloudFront はレスポンスヘッダポリシーで全応答に `Cross-Origin-Resource-Policy: cross-origin` と CORS (`Access-Control-Allow-Origin: *`) を付ける (`image_delivery/edge`)
- DB のバックアップは WAL-G による S3 への継続アーカイブ + DLM の EBS スナップショット。詳細は [db-backup-recovery.md](db-backup-recovery.md)
- 監視は CloudWatch (ログ・アラーム) → SNS でメール通知 (`app/logger`, `app/observer`)。EC2 の CPU・メモリ使用率・ステータスチェックと、DB の項目 ([db-backup-recovery.md](db-backup-recovery.md#監視-appobserver)) をアラームにしている。コストは `budget` で月額予算アラートを設定している
- CloudWatch Logs (保持 7 日) は、EventBridge Scheduler が毎日 00:30 UTC に起動する Lambda が 2 日前の 1 日分 (UTC) を S3 (`<app_name>-logs`) にエクスポートする。ログがエクスポート可能になるまで最大 12 時間かかるため前日分は対象にしない。S3 には `<ロググループ名>/YYYY/MM/DD/` に gzip で置かれ、90 日で Glacier Instant Retrieval に移し 365 日で削除する。リトライ後も失敗すると SNS でメール通知する。保持期間内の日なら Lambda を `{"date": "YYYY-MM-DD"}` で手動実行して再エクスポートできる (`app/logger`, `app/observer`)

## OS・PostgreSQL の更新

| 対象 | 方法 |
| --- | --- |
| OS (PostgreSQL を含む) のセキュリティ更新 | dnf-automatic が毎日 05:00 JST 頃に適用する (`modules/app/server/dnf-automatic*.conf`)。AL2023 のリポジトリは `releasever=latest` で常に最新リリースを参照する |
| PostgreSQL のマイナー更新 | dnf-automatic の後に `nari-note-post-update` (`modules/app/server/nari-note-post-update.sh`) が `postgresql17*` をセキュリティ更新に限らず適用する |
| 更新の反映 | `nari-note-post-update` が `dnf needs-restarting -s` で古いバイナリのまま動いている PostgreSQL を検出して再起動する (数秒停止する)。nginx は `nginx-upgrade` (USR2) で接続を切らずにバイナリを入れ替える。カーネル等の更新時は dnf-automatic が OS を再起動する。アプリは自動では再起動せず、次回デプロイか OS 再起動で反映される |
| 前提条件 | 直近 6 時間以内にベースバックアップが成功していない日は更新を見送る。`nari-note-post-update` は `nari-note-db-backup` と同じロックを取り、ベースバックアップ・リストアの実行中は PostgreSQL の更新・再起動を翌日に見送る |

結果は `journalctl -u dnf-automatic` で確認する。実行中のバージョンの確認と手動での更新は Session Manager で接続して以下を実行する。

```bash
sudo -u postgres psql -Atc 'SELECT version(), pg_postmaster_start_time()'
rpm -q --last postgresql17-server
sudo dnf needs-restarting -s
# 手動で更新する場合 (先にベースバックアップを取る)
sudo nari-note-db-backup base
sudo dnf -y upgrade 'postgresql17*' && sudo systemctl restart postgresql
```

## Terraform / Terragrunt の構成方針

| 項目 | 方針 |
| --- | --- |
| 環境分割 | `terraform/prod/`・`terraform/dev/` をディレクトリで分け、共通の設定は `terraform/root.hcl` に置く。環境ごとの値は `env.hcl` の `env_name` / `app_name` (`nari-note` / `nari-note-dev`) だけ。dev は prod の一部ユニットだけを持ち (リストア訓練等に使う)、使い捨てなのでバケットを `force_destroy` にし、VPC の AZ を 1 つに絞り、DB のヘルスメトリクスを送らない (各ユニットの `inputs`) |
| モジュール | リソース定義は `modules/<group>/<unit>/` に置き、環境側は `terragrunt.hcl` で参照するだけにする。環境差分は `inputs` / `terraform.tfvars` で渡す |
| ユニット粒度 | `network/vpc` `app/server` `db/backup` のように役割ごとに state を分け、ユニット間は `terraform_remote_state` で参照する。依存順は各 `terragrunt.hcl` の `dependencies` に書く |
| state | S3 バケット `nari-note-terraform` に `<env_name>/<group>/<unit>/terraform.tfstate` で保存し、S3 のネイティブロック (`use_lockfile`) を使う |
| state バケット自身 | `terraform/backend/` (素の Terraform) で作成し、その tfstate だけは例外的に Git 管理する。全環境の state を置くので `prevent_destroy` で削除を防ぐ |
| 予算アラート | `terraform/budget/` (素の Terraform)。state は state バケットの `budget/terraform.tfstate` |
| 生成ファイル | `backend.tf` / `provider.tf` / `terraform.tf` は `root.hcl` が `terragrunt-template/` から生成する。Terraform のバージョンは `.terraform-version` を、AWS プロバイダのバージョンは `root.hcl` で固定する。`.terraform.lock.hcl` はコミットする |
| 秘匿値 | 各ユニットの `terraform.tfvars` に置き、Git 管理しない (`infrastruture/.gitignore`) |
| ツールのバージョン | `.terraform-version` / `.terragrunt-version` (tenv が参照) |

## デプロイとリリース

ブランチは `develop` (デフォルト) で開発し、リリース時に `develop` → `main` の PR をマージする。

| 対象 | トリガー | 仕組み |
| --- | --- | --- |
| フロント | `main` への PR マージ | `.github/workflows/cloudflare-deploy.yml` が Cloudflare の Deploy Hook を叩き、Cloudflare 側でビルド・デプロイする |
| フロント (develop) | `develop` への PR マージ | 同ワークフローが `develop` ブランチ用の Deploy Hook を叩き、Workers Builds の Preview としてビルドする。本番には反映せず Preview URL で配信し、バックエンドは本番に繋がる |
| バックエンド | 手動 | 手元からリリース対象のコミットで `scripts/deploy.sh` を実行する |
| 将棋エンジン | 手動 | 手元から `scripts/deploy-engine.sh` を実行する。Docker で WebAssembly 版をビルドし、`<app_name>-images` の `engine/<版>/` に置く。フロントの `ENGINE_VERSION` をその版にしてデプロイすると切り替わる |
| インフラ | 手動 | 対象ユニットで `terragrunt plan` / `apply` |

GitHub Actions のワークフロー (`.github/workflows/`) は次のとおり。インフラとバックエンドのデプロイは行わない。

| ワークフロー | トリガー | 内容 |
| --- | --- | --- |
| Backend Test | `nari-note-backend/` を変える PR | `dotnet test` (Release ビルドと Testcontainers の結合テスト) |
| Frontend Check | `nari-note-frontend/` を変える PR | `npm run lint` と `npm run build` |
| Claude Code Review | コード・インフラ・スクリプト・`.github/` を変える PR (Markdown だけの変更は除く) | `.claude/commands/pr-review.md` でレビューし、PR にコメントする |
| Claude Code | Issue・PR のコメント等での `@claude` のメンション | Claude Code がメンションの指示を実行する |
| Cloudflare Workers Deploy | `main` / `develop` への PR マージ | フロントの Deploy Hook を叩く |
| Warm Cache | `develop` への push で依存が変わったとき | 全 PR から使えるよう、node_modules と .NET SDK・NuGet のキャッシュを作る |
手元でフロントをデプロイ・確認する場合は `nari-note-frontend` で `npm run deploy` / `npm run preview` (OpenNext でビルドして wrangler で実行) を使う。

```mermaid
sequenceDiagram
    autonumber
    actor Dev as 開発者
    participant GH as GitHub
    participant CF as Cloudflare
    participant Local as 手元 (scripts/deploy.sh)
    participant S3 as S3 (deploy)
    participant SSM as SSM Run Command
    participant EC2 as EC2 (nari-note-deploy)

    Dev->>GH: develop -> main の PR をマージ
    GH->>CF: Deploy Hook (cloudflare-deploy.yml)
    CF->>CF: フロントをビルドして Workers へデプロイ

    Dev->>Local: ./scripts/deploy.sh
    Local->>Local: dotnet publish (linux-arm64, 単一バイナリ)
    Local->>S3: releases/<日時>-<SHA>/ と latest/ にアップロード
    Local->>SSM: send-command (AWS-RunShellScript)
    SSM->>EC2: releases/<日時>-<SHA>/ を取得して deploy
    EC2->>EC2: 待機系に配置して起動 (起動時にマイグレーション適用)
    EC2->>EC2: /health が成功するまで待つ (既定 120 秒)
    alt ヘルスチェック成功
        EC2->>EC2: upstream を待機系へ切替、nginx reload
        EC2->>EC2: 旧系統を 30 秒ドレインして停止
    else 失敗
        EC2->>EC2: 待機系を停止して中止 (稼働系統はそのまま)
    end
    SSM-->>Local: 結果と status を表示
```

### Blue/Green

同一 EC2 上で blue / green の 2 系統を systemd テンプレートユニット `nari-note-backend@{blue,green}` (ポート 5001 / 5002) として持ち、nginx の upstream を切り替えて無停止デプロイする。

- nginx の向き先 `/etc/nginx/nari-note-backend/active-upstream.conf` は EC2 上の `nari-note-deploy` (`modules/app/server/nari-note-deploy.sh`) だけが書き換える
- メモリ節約のため、切替時以外は 1 系統だけを動かす。切替中の一時的なメモリ使用量は約 2 倍になる
- `deploy.sh` は毎回リポジトリの `nari-note-deploy.sh` をリリースに含めて上書きする。`latest/` はインスタンス再作成時に userdata が取得する
- 対象インスタンスは Name タグ `<APP_NAME>-app-server` の稼働中インスタンス。dev や特定インスタンスを対象にするには `scripts/.env` (`scripts/.env.example` 参照) で `APP_NAME` / `EC2_INSTANCE_ID` を指定する。AWS 認証は aws-vault のプロファイル (`AWS_VAULT_PROFILE`、既定 `narinote`)

### ロールバック

旧系統のバイナリは次回デプロイまで残るため、直前のバージョンへ戻せる。

```bash
./scripts/rollback.sh
# EC2 上で直接行う場合 (Session Manager で接続)
sudo nari-note-deploy rollback
sudo nari-note-deploy status
```

### マイグレーションの注意

- 新旧 2 系統が同じ DB を共有し、新系統は起動時にマイグレーションを適用する。切替中は旧バージョンも新スキーマで動くため、マイグレーションは後方互換 (expand / contract) にする
- 後方互換でないマイグレーションを含むリリースはロールバックできない

# nari-note-engine

マイ定跡の研究盤が使う将棋エンジン。局面を最長 30 秒解析し、読みが深くなるたびに候補手と評価値をストリーミングで返す。Node.js で書き、依存パッケージは無い。本番は Lambda で動かし、API サーバー（EC2）は `ShogiEngine:FunctionName` の関数を InvokeWithResponseStream で呼ぶ。ローカルでは同じ処理を HTTP サーバーで動かし、バックエンドは `ShogiEngine:BaseUrl` を呼ぶ。どちらも設定が無い環境では解析が無効になる。

| ファイル | 内容 |
| --- | --- |
| `src/service.mjs` | 解析の入口。Lambda と HTTP サーバーで共通 |
| `src/index.mjs` | Lambda のハンドラー（レスポンスストリーミング） |
| `src/server.mjs` | ローカル用の HTTP サーバー |
| `src/usi.mjs` | USI エンジンとの通信と、読み筋の組み立て |
| `test/` | 単体テスト（`npm test`） |
| `scripts/build-lambda.sh` | Lambda に配る zip を作る |
| `engine/` | エンジンと評価関数を `engine/<エンジン名>/` に置く（Git 管理外） |
| `build/` | ビルドした zip（Git 管理外） |

## エンジン

研究盤の解析では、次の 2 つからユーザーが選ぶ。どちらもやねうら王（GPLv3）に、やねうら王の作者が MIT License で公開している評価関数を載せたもの。評価関数は [pixivFANBOX](https://yaneurao.fanbox.cc/posts/12761272) から入手する。

| エンジン名 | 評価関数 | NNUE のアーキテクチャ |
| --- | --- | --- |
| `tsuyouraou-mini` | つようら王11mini | `SFNN_ka2_4096_8_64_progress8` |
| `tsuyouraou-micro` | つようら王11micro | `SFNN_ka2_2048_8_64_progress8` |

- アーキテクチャはやねうら王のビルド時に埋め込まれるので、評価関数ごとに実行ファイルを分ける
- progress 付きのアーキテクチャは、`nn.bin` と同じフォルダに `progress.bin` が要る。配布物に入っているライセンス表記も同じフォルダに置く
- `FV_SCALE` は作者が示す最適値の 24 にする（`src/service.mjs`）

```
engine/
  tsuyouraou-mini/
    YaneuraOu-by-gcc または *.exe   # ローカルで使う実行ファイル（zip にはビルドしたものを入れる）
    eval/nn.bin, eval/progress.bin
  tsuyouraou-micro/
    （同じ構成）
```

エンジン名は `src/service.mjs` の `ENGINES`、`scripts/build-lambda.sh` と `Dockerfile` の `ENGINES`、`docker-compose.yml` のマウント先、バックエンドの `AnalysisEngine`、フロントの `features/playbook/utils/analysisEngine.ts` で揃える。

## ローカルで動かす

### Docker Compose

リポジトリルートの `docker-compose.yml` の `engine` サービスで動く。イメージのビルド時に `scripts/build-lambda.sh` と同じ版・アーキテクチャのやねうら王をビルドし、評価関数はホストの `engine/<エンジン名>/eval/` をマウントする。API コンテナには `ShogiEngine__BaseUrl=http://engine:8790` を渡している。

```bash
# リポジトリルートで。engine/<エンジン名>/eval/ に nn.bin と progress.bin を置いてから起動する
docker compose up -d engine api
```

| ビルド引数 | 内容 |
| --- | --- |
| `YANEURAOU_REF` / `ENGINES` | やねうら王の版とエンジン名・アーキテクチャ。`scripts/build-lambda.sh` の値と揃える |
| `TARGET_CPU` | やねうら王の `TARGET_CPU`。既定は `AVX2`。AVX2 の無い CPU では `SSE42` 等を指定する |

### ホストで直接

Node.js 24 以上が必要。

```bash
cd nari-note-engine
# engine/<エンジン名>/ に実行ファイルと評価関数を置くか、ENGINE_PATH で指定する
node src/server.mjs --port 8790
```

バックエンドは環境変数 `ShogiEngine__BaseUrl=http://localhost:8790` を付けて起動する。

| 環境変数 | 内容 |
| --- | --- |
| `ENGINE_PATH` | `engine/<エンジン名>/` に実行ファイルが無いときに、どのエンジン名でも使う実行ファイル。評価関数を埋め込んだエンジンで手元の動作だけ確かめるとき用 |
| `HOST` / `PORT` | 待ち受けアドレス。既定は `127.0.0.1:8790` |

## Lambda

関数は `<app_name>-shogi-engine`（Node.js 24、x86_64、1,769MB = 1 vCPU、タイムアウト 45 秒）。Terraform は `infrastruture/terraform/modules/app/engine`。Lambda のマネージドランタイムでレスポンスストリーミングに対応しているのは Node.js だけなので、エンジンを Node.js で書いている。

### タイムアウトと同時実行数

- 課金は実行時間に比例する。解析は 30 秒で打ち切る（`src/service.mjs` の `MAX_ANALYZE_MS`）ので、1 回の呼び出しは最長で約 30 秒かかる。タイムアウトの 45 秒は、コールドスタートで評価関数を読み込む時間の余裕。関数の残り時間が少なければ、30 秒より前でも止めて結果を書き終えてから返す
- ストリームが閉じられたら探索を止めるが、呼び出し元の切断がストリームに伝わるかは保証されていないので、課金の上限は 30 秒の打ち切りで抑える
- バックエンドの Lambda クライアントは、タイムアウトを関数より長い 55 秒にし（Invoke API はクライアントの読み取りタイムアウトを関数のタイムアウトより長くするよう求めている）、自動再試行を切っている（`InfrastructureServiceInstaller`）。関数のタイムアウトを変えるときは、このクライアント側の値も合わせて変える
- 同時実行数は予約していない（`reserved_concurrency = null`）ので、リージョン内のアカウント全体の上限（既定 1,000）まで広がる。新規アカウントはこの上限が低く設定されていて、使用状況に応じて AWS が自動で引き上げる
- 予約できるのは「予約されていない同時実行数 − 100」まで（予約しない関数のために常に 100 が残される）。上限が低いうちは予約すると apply が失敗するので、上限が十分に上がってから、`prod/app/engine` の `inputs` で `reserved_concurrency` を設定して、同時に動く数（＝ 課金の上限）を抑える。上限は Service Quotas で引き上げを申請することもできる
- 上限に達すると Lambda は呼び出しを `TooManyRequestsException`（429）で断る。クライアントは再試行しないので、局面の解析はエラーになる

### ビルドとデプロイ

`scripts/build-lambda.sh` は Lambda と同じ Amazon Linux のイメージ（`public.ecr.aws/lambda/nodejs:24`）の中で、エンジンごとにやねうら王（AVX2）を g++ でビルドし、`engine/<エンジン名>/eval/`・`src/` の `.mjs`（`server.mjs` を除く）と合わせて `build/nari-note-engine.zip` にまとめる。Docker が必要。

| 環境変数 | 内容 |
| --- | --- |
| `YANEURAOU_REF` | ビルドするやねうら王のコミット SHA（ブランチ名・タグ名も可）。既定は `scripts/build-lambda.sh` に固定した SHA |

ビルドする日によって評価値や最善手が変わらないよう、やねうら王の版は `scripts/build-lambda.sh` の既定値で固定している。上げるときは既定値の SHA を書き換えてコミットし、デプロイする。

デプロイはリポジトリルートで `scripts/deploy-engine.sh` を実行する。zip をビルドして `<app_name>-deploy` バケットの `engine/releases/<日時>-<コミット>/` と `engine/latest/` に置き、Lambda のコードを差し替える。関数がまだ無い場合は zip を置くだけで終わるので、その後に `app/engine` を apply する（関数は `engine/latest/` の zip で作られる）。

### 呼び出し

ペイロードの `action` で処理を選ぶ（今は `analyze` だけ）。入力は `{sfen, engine, line_count}`（MultiPV は `line_count`、1〜10）。

出力は 1 行 1 JSON（NDJSON）のストリームで、全候補の深さがそろうたびに 1 行書き出し、30 秒経つと終わる。

| 行 | 内容 |
| --- | --- |
| `{depth, lines: [{usi, score, pv}]}` | その深さの候補手。score は手番側から見た値。終局した局面は `depth` が 0 で `lines` が空の 1 行だけ |
| `{error}` | 失敗。この行で終わる |

HTTP サーバーでは同じ入出力を `POST /analyze` で受ける（`GET /health` もある）。新しい解析が来たら、同じエンジンで実行中の解析を止めてから始める。

## 探索

探索は `Threads=1`、局面ごとに `usinewgame` で、同じ深さの結果は毎回同じになる。打ち切りは時間で行うので、最後に届く深さは負荷によって変わる。

- 先に `go depth 1` で読み、終局しているか（`bestmove resign` / `win`）と候補の数を確かめてから `go infinite` にする。`go infinite` は終局した局面でも `stop` が来るまで何も出力しないため
- MultiPV の各行は反復の途中でも出力され、まだ読んでいない順位は前の反復の深さのまま出る。`PvInterval=0` と `ConsiderationMode=true` で全反復を出させ、全行の深さがそろった組だけを結果として書き出す

## 参考

- [Lambda のクォータ](https://docs.aws.amazon.com/ja_jp/lambda/latest/dg/gettingstarted-limits.html)
- [予約済み同時実行数の設定](https://docs.aws.amazon.com/ja_jp/lambda/latest/dg/configuration-concurrency.html)
- [Invoke API（TooManyRequestsException、クライアントのタイムアウト）](https://docs.aws.amazon.com/lambda/latest/api/API_Invoke.html)
- [Lambda のレスポンスストリーミング](https://docs.aws.amazon.com/lambda/latest/dg/configuration-response-streaming.html)
- [InvokeWithResponseStream API](https://docs.aws.amazon.com/lambda/latest/api/API_InvokeWithResponseStream.html)
- [Lambda での AVX2 の利用](https://docs.aws.amazon.com/lambda/latest/dg/runtimes-avx2.html)

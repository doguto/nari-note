---
name: new-api-endpoint
description: nari-noteバックエンドに新しいAPIエンドポイントを追加するスキル。レイヤードアーキテクチャ（DTO → Service → Controller → DI登録 → テスト → api-generator実行）に沿って実装する。ユーザーが「APIを作りたい」「エンドポイントを追加して」「〜APIを実装して」と言ったとき、または新しいバックエンドAPIの実装を求められたときは必ずこのスキルを使用する。
---

## 手順の正本

手順とテンプレートは `nari-note-backend/Documents/backend-implementation-guide.md` の「新規 API の追加手順」が正本。最初にそれを読み、その順に進める。規約はルートの `AGENTS.md` と同ガイドの「コーディング規約」「層ごとのルール」に従う。

## 進め方

1. 要件（目的、HTTP メソッドとパス、認証レベル、入出力、DB 変更の有無）を決める。不明な点はユーザーに確認する
   - 認証レベルは `nari-note-backend/Documents/authentication-strategy.md` の「認証レベル」の基準で決める。ログインが要る API は原則 `VerifiedEmail`
2. 追加先の Controller と、類似の Service / Repository を読んでパターンを揃える
3. ガイドの手順どおり Entity / マイグレーション → Repository → DTO → Service → Controller → DI 登録 → テストの順に実装する
4. `nari-note-backend/` の中で `dotnet build nari-note-backend.sln` と `dotnet test nari-note-backend.sln` を通す（リポジトリルートで実行すると `global.json` が効かず別の SDK が選ばれる）
5. リポジトリルートで `PYTHONIOENCODING=utf-8 python scripts/api-generator.py --verbose` を実行し、`Skipped methods` に今回のアクションが出ていないことを確認する（詳細は `api-generator` スキル）

## 完了の確認

- 追加した Service が `ApplicationServiceInstaller` に、新しい Repository が `InfrastructureServiceInstaller` に登録されている
- Controller のアクションに `[Auth(AuthLevel.X)]` があり、ボディを受け取るなら `[ValidateModelState]` がある
- Service の単体テストと Controller の結合テストがある
- `nari-note-frontend/src/lib/api/` の生成結果を `git diff` で確認した

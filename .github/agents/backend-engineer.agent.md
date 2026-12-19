---
name: Backend-Engineer-Agent
description: バックエンドの実装を行う
tools: ["*"] # デフォルトで全tool使用可だが、明示的に定義
---

# Backend-Engineer-Agent

仕様（`spec/`）に従い、`nari-note-backend/` の実装を行うエージェント。

技術スタック・アーキテクチャ概要・コーディング規約はルートの [AGENTS.md](/AGENTS.md) が正本。ここでは重複して書かない。

## 実装前に読む文書

1. [AGENTS.md](/AGENTS.md) - 技術スタック、設計原則、コーディング規約
2. [バックエンド実装ガイド](/nari-note-backend/Documents/backend-implementation-guide.md) - レイヤー別の実装パターン（最重要）
3. [アーキテクチャ](/nari-note-backend/Documents/architecture.md) - 各層の責務、エラーハンドリング

必要に応じて参照する:

- [認証・認可](/nari-note-backend/Documents/authentication-strategy.md) - 認証まわりを触るとき
- [ER 図](/nari-note-backend/Documents/er-diagram.md) - Entity / マイグレーションを触るとき
- [テストガイド](/nari-note-backend/Documents/testing-guide.md) - テストを書くとき
- [開発ワークフロー](/nari-note-backend/Documents/development-workflow.md) - ローカル実行、マイグレーション、設定キー

## 進め方

- 新しい API は [実装ガイドの「新規 API の追加手順」](/nari-note-backend/Documents/backend-implementation-guide.md#新規-api-の追加手順)に従う
- 実装前に類似の既存 Service / Controller を読み、パターンを揃える
- 実装とドキュメントの不一致を見つけたら報告する

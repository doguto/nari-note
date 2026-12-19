# バックエンド実装ガイド

バックエンドのコーディング規約と、層ごとの実装ルールをまとめる。層の構成と例外→HTTP ステータスの対応は [architecture.md](./architecture.md) を参照。

## コーディング規約

### フィールドと `this.`

- private フィールドは `_` を付けないキャメルケース。`readonly` を付ける
- クラスフィールドの `private` 修飾子は省略する（`public` / `protected` / `internal` は明記する）
- private フィールドへのアクセスには `this.` を付ける

```csharp
public class GetArticleContentService
{
    readonly IArticleRepository articleRepository;

    public GetArticleContentService(IArticleRepository articleRepository)
    {
        this.articleRepository = articleRepository;
    }
}
```


### コメント

- XML ドキュメントコメント（`/// <summary>` 等）は使わず、`//` で書く
- コードを読めば分かることは書かない。書くのは「なぜそうしているか」（制約、セキュリティ上の理由、意図的な非対称など）
- ログメッセージは英語のシステム的な文言にし、値は構造化ログのプレースホルダで渡す（例: `"Outbox message failed. Id={Id}"`）

### 日付時刻

- 現在時刻は DI した `TimeProvider` から `timeProvider.UtcNow()` で取得する。`DateTime.UtcNow` / `DateTime.Now` は使わない（テストで時刻を固定できなくなるため）
- Entity は自分で現在時刻を取得しない。判定に時刻が必要なら引数で受け取る（例: `article.IsPubliclyVisibleAt(now)`）
- `CreatedAt` / `UpdatedAt` は未設定なら `NariNoteDbContext` が保存時に設定する。更新時の `UpdatedAt` は Service で明示的に設定する

### ID の ValueObject（Vogen）

- Entity の ID は Vogen の ValueObject を使う（`UserId`, `ArticleId` 等。`Src/Domain/ValueObject/EntityKeyObject.cs`）。`int` / `Guid` を直接扱わず、型で取り違えを防ぐ
- 新しい Entity を追加したら、ValueObject の定義に加えて、UUID の場合は `Src/Infrastructure/Database/IdValueGenerator/` に採番クラス（UUID v7）を、JSON で返す場合は `Src/Infrastructure/Binding/ValueObjectJsonConverterFactory.cs` への登録を追加する
- int の ID は DB の IDENTITY 列で採番する

### 例外の使い分け

Controller / Service / Repository で try-catch はしない。状況に合った例外を throw すれば、グローバル例外ハンドラーが HTTP ステータスに変換する。

| 状況 | 例外 |
|---|---|
| 入力不正、ビジネスルール違反、無効なトークン | `ArgumentException` |
| リソースが存在しない | `KeyNotFoundException`（通常は Repository の `FindForce*Async` に任せる） |
| 他人のリソースを操作しようとした | `ForbiddenException` |
| 重複・状態の競合 | `ConflictException` |
| 送信間隔などの回数制限 | `TooManyRequestsException` |

- 例外メッセージは（500 以外）そのままクライアントに返るため、ユーザーに見せる日本語で書く
- 存在を隠したいリソース（他人の下書き等）は 403 ではなく 404 にする

## 層ごとのルール

### Controller

- `ApplicationController` を継承し、認証済みユーザーは `UserId` / `UserName` / `IsEmailVerified` で参照する
- 各アクションに `[Auth(AuthLevel.X)]` を付ける（レベルの意味は [authentication-strategy.md](./authentication-strategy.md#認証レベル)）。リクエストボディを受け取るアクションには `[ValidateModelState]` を付ける
- 1 アクションで呼ぶ Service は 1 つ。ビジネスロジックは書かない
- パスパラメータの ID は ValueObject 型（`ArticleId` 等）で受け取る
- 外部ストレージへの書き込み等でリクエスト全体のトランザクションを張りたくない場合は `[NoTransaction]` を付ける

### Service

- **API 一個につき Service 一個**。クラス名は `{動詞}{対象}Service`、公開メソッドは `ExecuteAsync` 1 つ
- 入力は Request DTO（必要に応じて `UserId` 等の引数を追加）、出力は Response DTO
- Repository / Gateway の interface に依存する。DbContext や外部 SDK を直接使わない
- メール送信・Discord 通知は直接呼ばず、`OutboxMessage` を `IOutboxMessageRepository` に追加する（[architecture.md](./architecture.md#outbox-によるメールdiscord-通知の配送)）
- トランザクションはミドルウェアが張るので、Service では管理しない。外部ストレージの削除など DB でロールバックできない処理は、DB 操作の後に置く

### Repository

- interface は `Src/Domain/Repository/`、実装は `Src/Infrastructure/Repository/`。共通操作は `IRepository<T, TId>` を継承する
- `Find*Async` は見つからなければ `null`、`FindForce*Async` は `KeyNotFoundException` を throw
- 必要なナビゲーションプロパティは明示的に `Include` する。一覧表示など重い列が不要な場合は `Src/Domain/ReadModel/` の型に射影して取得する
- キャッシュ等のインフラ最適化はここで吸収し、Service に漏らさない

### Entity

- `Src/Domain/Entity/` に置き、`EntityBase` を継承する
- 制約は Data Annotations（`[Key]`, `[Required]`, `[MaxLength]`, `[Index]` 等）で書き、リレーションと削除時の挙動は `NariNoteDbContext.OnModelCreating` で設定する
- 非 null のプロパティには `required` を付ける
- 単純なドメインロジック（公開状態の判定、いいね済み判定等）は Entity のメソッドに置く

### DTO

- Request は `Src/Application/Dto/Request/`、Response は `Src/Application/Dto/Response/`。名前は `{Service 名から Service を除いたもの}Request / Response`
- Request には DataAnnotations の検証属性と日本語のエラーメッセージを付ける
- JSON は camelCase で出力される。DTO はフロントエンドの API コード生成（`scripts/api-generator.py`）の入力になるため、変更したら再生成する

## 新規 API の追加手順

パスは `nari-note-backend/` からの相対。コマンドは `nari-note-backend/` で実行する（スクリプトはリポジトリルート）。

### 1. 要件を決める

- 目的、HTTP メソッドとパス、追加先の Controller（ルートは `api/[controller]`。例: `ArticlesController` → `/api/articles/...`）
- 認証レベル。ログインが要る API は原則 `VerifiedEmail`。基準は [authentication-strategy.md](./authentication-strategy.md#認証レベル)
- リクエスト（ボディ・パスパラメータ・クエリ）とレスポンス
- DB 変更の有無

類似の Service / Controller / Repository を先に読み、パターンを揃える。

### 2. DB 変更（必要な場合）

`Src/Domain/Entity/` の Entity を追加・変更し、マイグレーションを作る（[development-workflow.md](./development-workflow.md#マイグレーション)）。

```bash
dotnet ef migrations add <マイグレーション名>
```

### 3. Repository（必要な場合）

interface（`Src/Domain/Repository/I{Name}Repository.cs`）と実装（`Src/Infrastructure/Repository/{Name}Repository.cs`）にメソッドを追加する。新しい Repository は `Src/Infrastructure/InfrastructureServiceInstaller.cs` に登録する。

```csharp
services.AddScoped<I{Name}Repository, {Name}Repository>();
```

### 4. Request / Response DTO

`Src/Application/Dto/Request/{ActionName}Request.cs`（ボディもパラメータも無ければ不要）

```csharp
using System.ComponentModel.DataAnnotations;

namespace NariNoteBackend.Application.Dto.Request;

public class {ActionName}Request
{
    [Required(ErrorMessage = "〜は必須です")]
    [MaxLength(255, ErrorMessage = "〜は255文字以内で入力してください")]
    public required string FieldName { get; set; }
}
```

`Src/Application/Dto/Response/{ActionName}Response.cs`（返すデータが無くても空クラスを作る。`{アクション名}Response` にしておくと api-generator がレスポンス型を推測できる）

```csharp
namespace NariNoteBackend.Application.Dto.Response;

public class {ActionName}Response
{
}
```

### 5. Service

`Src/Application/Service/{ActionName}Service.cs` を作り、`Src/Application/ApplicationServiceInstaller.cs` に `services.AddScoped<{ActionName}Service>();` を追加する。

```csharp
using NariNoteBackend.Application.Dto.Request;
using NariNoteBackend.Application.Dto.Response;
using NariNoteBackend.Domain.Repository;
using NariNoteBackend.Domain.ValueObject;

namespace NariNoteBackend.Application.Service;

public class {ActionName}Service
{
    readonly IUserRepository userRepository;

    public {ActionName}Service(IUserRepository userRepository)
    {
        this.userRepository = userRepository;
    }

    public async Task<{ActionName}Response> ExecuteAsync(UserId userId, {ActionName}Request request)
    {
        return new {ActionName}Response();
    }
}
```

認証不要の API では `UserId` 引数を省略する。

### 6. Controller

対象 Controller にフィールド・コンストラクタ引数・アクションを追加する。

```csharp
[HttpPost("path")]
[Auth(AuthLevel.VerifiedEmail)]
[ValidateModelState]
public async Task<ActionResult<{ActionName}Response>> {ActionName}([FromBody] {ActionName}Request request)
{
    var response = await this.{actionName}Service.ExecuteAsync(UserId!.Value, request);
    return Ok(response);
}
```

### 7. テスト

Service の単体テストと Controller の結合テストを書き（[testing-guide.md](./testing-guide.md)）、ビルドとテストを通す。結合テストは Docker が必要。

```bash
dotnet build
dotnet test
```

### 8. フロントエンドの API コード生成

リポジトリルートで実行し、`nari-note-frontend/src/lib/api/` を再生成する。`Skipped methods` に今回のアクションが出たら、戻り値を `ActionResult<{ActionName}Response>` にする。詳細は [api-generator スキル](../../.agents/skills/api-generator/SKILL.md)。

```bash
PYTHONIOENCODING=utf-8 python scripts/api-generator.py --verbose
```

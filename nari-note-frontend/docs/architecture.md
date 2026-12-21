# フロントエンドアーキテクチャ

なりノートのフロントエンドの設計方針をまとめる。技術スタックはルートの [AGENTS.md](../../AGENTS.md)、具体的な追加手順は [implementation-guide.md](./implementation-guide.md)、API コードの生成と使い方は [api-usage.md](./api-usage.md) を参照。

## 全体構成

```mermaid
flowchart LR
  Browser["ブラウザ"]
  subgraph Worker["Cloudflare Workers (Next.js / OpenNext)"]
    Pages["app/ の page.tsx<br/>(Server Component)"]
    Proxy["app/api/[...path]<br/>BFF プロキシ"]
    Own["app/api/og, app/api/link-preview<br/>(Next.js 側で処理)"]
  end
  Backend["ASP.NET Core API<br/>(API_URL)"]

  Browser -- "HTML 要求" --> Pages
  Browser -- "/api/* (Cookie 付き)" --> Proxy
  Browser -- "/api/og, /api/link-preview" --> Own
  Pages -- "lib/api/server.ts<br/>(metadata 用 GET)" --> Backend
  Proxy -- "X-Narinote-Kf を付与して転送" --> Backend
  Own -- "lib/api/server.ts" --> Backend
```

- ブラウザはバックエンドに直接アクセスしない。クライアントからの API 呼び出しはすべて同一オリジンの `/api/*` に送り、BFF プロキシが `API_URL` に転送する。
- `app/api/` 配下にある個別の Route Handler（OG 画像生成、リンクプレビュー）はキャッチオールより優先されるため、プロキシされずに Next.js 側で処理される。

## ディレクトリの役割

| パス | 役割 |
|---|---|
| `src/app/` | ルーティングのみ。`page.tsx` は metadata の生成と Guard の適用を行い、`features/*/pages` に委譲する |
| `src/features/{feature}/` | 機能ごとのモジュール。`pages/` `templates/` `organisms/` と、必要に応じて機能固有の `hooks/` `utils/` `types/` など |
| `src/features/global/organisms/` | ヘッダー・フッター・サイドバー・レイアウト・`AuthGuard` など、全体で使う機能ブロック |
| `src/components/ui/` | Atom（shadcn/ui ベースの部品と、機能をまたいで使う自作の最小部品） |
| `src/components/molecules/` | 機能をまたいで使う Molecule |
| `src/components/organisms/` | 機能をまたいで使う Organism（記事一覧など） |
| `src/lib/api/` | API クライアントと生成コード（[api-usage.md](./api-usage.md)） |
| `src/lib/providers/` | React Context プロバイダー（Query / Auth / Unauthorized / Forbidden） |
| `src/lib/hooks/` | 機能をまたぐカスタムフック |
| `src/lib/` のその他 | 棋譜プレイヤー（`kif-player/`）、OG 画像、リンクプレビュー、metadata 生成（`metadata.ts`）、サーバー側の環境変数の読み取り（`env.ts`）などの共通ロジック |

個々のファイル一覧は実際のディレクトリを参照すること。

## 5層 Atomic Design

UI は Page / Template / Organism / Molecule / Atom の 5 層で構成する。依存は上から下への一方向のみ。

```mermaid
flowchart TD
  Page["Page<br/>features/{feature}/pages"] --> Template["Template<br/>features/{feature}/templates"]
  Template --> Organism["Organism<br/>features/{feature}/organisms<br/>components/organisms"]
  Template --> Molecule
  Organism --> Molecule["Molecule<br/>components/molecules"]
  Organism --> Atom
  Molecule --> Atom["Atom<br/>components/ui"]
```

| 層 | 責務 | 持たないもの |
|---|---|---|
| Page | データ取得（TanStack Query フック）、状態、イベントハンドラ、ローディング・エラー分岐、Template への props 受け渡し。`'use client'` を付ける | レイアウトやスタイルの記述 |
| Template | ページの UI 構成とレスポンシブ対応。props で受けたデータとコールバックを Organism / Molecule に配る | API 呼び出し、グローバル状態の参照 |
| Organism | 特定の機能に属するまとまった UI（コメント欄、記事フォームの一部など）。それだけで完結する送信処理は内部に持ってよい | ページ全体のデータ取得 |
| Molecule | 機能をまたいで使う複合 UI（カード、フォームフィールド、確認モーダルなど） | 特定機能のロジック |
| Atom | 最小単位の UI（ボタン、入力、ローディング、エラー表示など） | 業務知識 |

配置ルール:

- 2 つ以上の機能で使うものは `components/` に置く（`ui` / `molecules` / `organisms`）。1 機能でしか使わない部品は、Atom・Molecule 相当の小さなものも含めて `features/{feature}/organisms/` に置く。
- 機能をまたぐページ枠（`MainLayout`、`PageWithSidebar` など）や Guard は `features/global/organisms/` に置く。
- 各ディレクトリの `index.ts` から再エクスポートし、`@/components/molecules` や `../organisms` のようにディレクトリ単位で import する。同じディレクトリ内の部品は `./{Name}` で import する（`index.ts` を経由すると循環参照になるため）。
- `hooks/` `utils/` などコンポーネント以外のディレクトリも同じく `index.ts` から再エクスポートする。`utils/` は `hooks/` や UI の層に依存させない。
- shadcn/ui の部品は CLI の生成どおり `index.ts` に含めず、`@/components/ui/button` のようにファイル単位で import する。
- サーバー側（`app/api/` の Route Handler、`generateMetadata`）から `lib/kif-player` や `lib/og` を使うときは、ファイル単位で import する。`lib/kif-player` の `index.ts` はクライアント部品も再エクスポートしているため。

## レンダリング方針

SEO に必要な metadata だけをサーバーで作り、本文はクライアントで取得・描画する。

```mermaid
sequenceDiagram
  participant B as ブラウザ
  participant P as app/.../page.tsx (Server)
  participant S as lib/api/server.ts
  participant C as features/.../pages (Client)
  participant X as BFF プロキシ
  participant API as バックエンド

  B->>P: GET /articles/123
  P->>S: generateMetadata で getArticleContent
  S->>API: GET /api/articles/123
  API-->>S: 記事
  P-->>B: title / OGP を含む HTML（本文はローディング表示）
  B->>C: ハイドレーション
  C->>X: useGetArticleContent → GET /api/articles/123
  X->>API: 転送
  API-->>C: 記事
  C-->>B: 本文を描画
```

- `app/` の `page.tsx` は Server Component とし、`params` / `searchParams` を `await` で解決して `features/*/pages` の Page に渡すだけにする。クライアントの `useParams` は使わない。公開ページは `generateMetadata` で `lib/api/server.ts` を使い、`lib/metadata.ts` の `buildPageMetadata` で metadata を組み立てる。取得に失敗しても `{}` を返してページ自体は表示する。
- metadata は `page.tsx` で export する。metadata のためだけの `layout.tsx` は置かない。
- ログイン必須のページは metadata に `robots: NO_INDEX_ROBOTS`（`lib/metadata.ts`）を設定し、`AuthGuard`（必要なら `VerifiedEmailGuard`）で Page を包む。
- Page 以下は Client Component で、データは TanStack Query で取得する。
- `server.ts` の fetch は `cache: 'no-store'` で、ページ単位のキャッシュは行わない。
- `sitemap.ts` / `robots.ts`、OG 画像（`app/api/og`）も `server.ts` を使ってサーバー側で生成する。

## API 通信

```mermaid
sequenceDiagram
  participant Page as Page (useXxx フック)
  participant Ep as endpoints.ts
  participant Cl as client.ts (axios)
  participant Px as app/api/[...path]
  participant API as バックエンド

  Page->>Ep: queryFn / mutationFn
  Ep->>Cl: apiClient.get('/api/...')
  Cl->>Px: 同一オリジン、withCredentials
  Px->>API: API_URL/api/... へ転送（Host 除去、X-Narinote-Kf 付与）
  API-->>Px: レスポンス（Set-Cookie 含む）
  Px-->>Cl: そのまま返す
  alt 401
    Cl->>Cl: unauthorizedHandler.trigger()
  else 403
    Cl->>Cl: forbiddenHandler.trigger(message, code)
  end
  Cl-->>Page: response.data / Error(message)
```

- `client.ts` の axios インスタンスは `baseURL` が空で、`/api/...` を同一オリジンに送る。Cookie は自動で送受信される。
- レスポンスインターセプターが `response.data` を返すため、呼び出し側は DTO をそのまま受け取る。エラー時はバックエンドの `message` があればそれを `Error` にして reject する。
- FormData 送信時は `Content-Type` を外して boundary をブラウザに付けさせる。
- プロキシは GET / POST / PUT / DELETE を転送する。

## 認証状態

認証は HttpOnly Cookie に入った JWT で行う。フロントエンドはトークンを扱わない。

```mermaid
flowchart TD
  Root["app/layout.tsx"] --> QP["QueryProvider"]
  QP --> AP["AuthProvider<br/>useGetCurrentUser で現在ユーザーを取得"]
  AP --> UP["UnauthorizedProvider<br/>401 でログイン誘導モーダル"]
  UP --> FP["ForbiddenProvider<br/>403 で権限エラー / メール認証誘導モーダル"]
  FP --> Children["各ページ"]
```

- `AuthProvider` は `useGetCurrentUser`（`GET /api/auth/me`）の結果から `userId` / `isLoggedIn` / `isEmailVerified` などを `useAuth()` で提供する。メール未認証のときだけ、ウィンドウフォーカスで再取得して別タブでの認証完了を反映する。
- Cookie の発行・削除はバックエンドが行う。ログイン・ログアウト・メール認証は `auth` の Mutation なので、成功時に現在ユーザーのクエリが invalidate されて認証状態が更新される（後述）。
- `AuthGuard` は未ログインなら `/login?redirect=...` に遷移させる（`useRequireAuth`）。ハイドレーション不一致を避けるため、マウント前と読み込み中はローディングを表示する。
- `VerifiedEmailGuard` / `useRequireVerifiedEmail` はメール未認証ユーザーの操作を止め、確認メールの再送導線を出す。ボタン操作の前に `ensureVerifiedEmail()` を呼ぶ使い方もある。
- `unauthorizedHandler` / `forbiddenHandler` は React の外（axios インターセプター）から Provider のモーダルを開くための橋渡し。Provider がマウント時にコールバックを登録し、インターセプターが 401 / 403 で `trigger()` する。401 のモーダルからは現在の URL を `redirect` に付けてログインページへ遷移する。
- ログイン後の `redirect` パラメータは、`/` で始まり `//` で始まらない相対パスのみ受け付ける（オープンリダイレクト対策）。

## TanStack Query のキャッシュ方針

`QueryProvider` の既定値は `staleTime` 1 分、`refetchOnWindowFocus: false`、`retry: 1`。

クエリキーは生成された `queryKeys`（`lib/api/hooks.ts`）を使う。

| 種類 | キー |
|---|---|
| パラメータ無しの GET | `[controller, functionName]` |
| パラメータ有りの GET | `[controller, functionName, params]` |

`controller` はバックエンドの Controller 名から作られる小文字の名前（`articles`、`users` など）。

Mutation フックは成功時に、同じ Controller の全クエリ（キー先頭が `[controller]`）を invalidate し、その後で呼び出し側が渡した `onSuccess` を呼ぶ。呼び出し側で `onSuccess` を指定しても、この invalidate は行われる。

- 同じ Controller 内の更新は自動で反映されるため、手動の `refetch()` や `invalidateQueries` は不要。ログイン・ログアウトも `auth` の Mutation なので現在ユーザーのクエリが invalidate される。
- 別の Controller のデータに影響する更新は、呼び出し側の `onSuccess` で `useQueryClient().invalidateQueries({ queryKey: queryKeys.xxx.yyy })` を追加で呼ぶ。

## ブラウザ内の将棋エンジン

マイ定跡の研究盤（`/playbooks/[id]`）の局面解析は、サーバーを使わずブラウザ内で行う。

| 部品 | 内容 |
| --- | --- |
| `public/engine/yaneuraou-host.js` | クラシック Worker。やねうら王の WebAssembly 版と評価関数を CDN から読み込み、USI のコマンドと出力の行を postMessage で中継する |
| `features/playbook/engine/yaneuraouEngine.ts` | Worker を起動して USI で解析する。エンジンは 1 つだけ動かし、新しい解析は実行中の解析を止めてから始める |
| `features/playbook/engine/engineAssets.ts` | 配信元（`ENGINE_VERSION`、`NEXT_PUBLIC_ENGINE_BASE_URL`）と、動かせる環境かの判定 |
| `features/playbook/hooks/usePlaybookAnalysis.ts` | 局面・エンジン・候補数・解析時間から解析し、記譜と先手から見た評価値に直して返す |

探索スレッドが SharedArrayBuffer を使うので、研究盤のページはクロスオリジン分離（COOP: same-origin / COEP: require-corp）する。

- ヘッダは `next.config.ts` の `headers()` が研究盤と `/engine/*` に付け、本番の静的配信では `public/_headers` が `/engine/*` に付ける
- ヘッダは文書を読み込んだときにだけ効くので、`src/lib/CrossOriginIsolationReloader.tsx` がクライアント遷移で研究盤に出入りしたときに読み込み直す
- 研究盤で読む別オリジンの資産（アバター画像、エンジン）は、画像 CDN が付ける `Cross-Origin-Resource-Policy: cross-origin` で読み込める。付けていない外部のスクリプト（Google Analytics など）は研究盤では読み込まれない

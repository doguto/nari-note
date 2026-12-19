# UI Components

Atom を置くディレクトリ。

- shadcn/ui の CLI で生成した部品（kebab-case のファイル名）。`index.ts` には含めず、`@/components/ui/button` のようにファイル単位で import する
- 機能をまたいで使う自作の最小部品（`LoadingSpinner`、`ErrorMessage`、`EmptyState` など）。`index.ts` から再エクスポートし、`@/components/ui` から import する

1 機能でしか使わない部品はここに置かず、`features/{feature}/organisms/` に置く。

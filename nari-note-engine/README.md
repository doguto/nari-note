# nari-note-engine

マイ定跡の研究盤がブラウザ内で動かす将棋エンジン。やねうら王の評価関数の計算を [nnue-wasm](https://github.com/doguto/nnue-wasm) に差し替えて emscripten で WebAssembly にビルドし、評価関数と一緒に画像 CDN（CloudFront + S3）から配る。サーバーでは動かさない。

## 構成

| パス | 内容 |
| --- | --- |
| `scripts/build-wasm.sh` | Docker の emsdk イメージの中でやねうら王を評価関数ごとにビルドし、`build/engine/<版>/` に成果物を置く |
| `engine/` | 評価関数を `engine/<エンジン名>/eval/` に置く（Git 管理外） |
| `build/` | ビルドの成果物（Git 管理外） |

ブラウザ側の実装は `nari-note-frontend` にある（`public/engine/yaneuraou-host.js`、`src/features/playbook/engine/`）。

## エンジンと評価関数

研究盤の解析では、次の 2 つからユーザーが選ぶ。どちらもやねうら王（GPLv3）に、やねうら王の作者が MIT License で公開している評価関数を載せたもの。評価関数は [pixivFANBOX](https://yaneurao.fanbox.cc/posts/12761272) から入手する。

| エンジン名 | 評価関数 | NNUE のアーキテクチャ |
| --- | --- | --- |
| `tsuyouraou-mini` | つようら王11mini | `SFNN_ka2_4096_8_64_progress8` |
| `tsuyouraou-micro` | つようら王11micro | `SFNN_ka2_2048_8_64_progress8` |

- アーキテクチャはやねうら王のビルド時に埋め込まれるので、評価関数ごとに WebAssembly を分ける
- progress 付きのアーキテクチャは `nn.bin` と同じ場所に `progress.bin` が要る
- エンジン名はフロントの `ANALYSIS_ENGINES` の id と同じにする（配信元のディレクトリ名になる）

評価関数は次のように置く。`LICENSE` は配布物に付いてくる許諾文で、成果物に同梱する。

```
engine/
  tsuyouraou-mini/
    eval/
      nn.bin
      progress.bin
      LICENSE
  tsuyouraou-micro/
    eval/
      nn.bin
      progress.bin
      LICENSE
```

## ビルド

```bash
nari-note-engine/scripts/build-wasm.sh
```

- nnue-wasm は `NNUE_WASM_REF` で固定した版を取得し、評価関数ごとに専用の計算コード（WebAssembly SIMD）を生成する
- やねうら王は nnue-wasm の `integrations/yaneuraou/YANEURAOU_REF` の版を取得し、同じ場所の `yaneuraou.patch` を当てて `COMPILER=em++ TARGET_CPU=WASM` でビルドする。起動時に作る探索スレッドの Worker の数（`PTHREAD_POOL_SIZE`）もここで変える
- 評価値は差し替え前のやねうら王と一致する。一致は nnue-wasm の CI が両方の評価関数で確かめている
- やねうら王の版を上げるときは、先に nnue-wasm のパッチを新しい版に合わせ、その版を `NNUE_WASM_REF` に指定する
- 成果物は `build/engine/<版>/<エンジン名>/` の `yaneuraou.js`・`yaneuraou.worker.js`・`yaneuraou.wasm`・`nn.bin`・`progress.bin`・`EVAL_LICENSE` と、`build/engine/<版>/` の `YANEURAOU_LICENSE`・`YANEURAOU_REF`・`NNUE_WASM_LICENSE`・`NNUE_WASM_REF`
- `<版>` は既定で `<ビルドした日 (YYYYMMDD)>-<nari-note のコミットの短縮 SHA (7 桁)>`（例: `20261201-a572de4`）。やねうら王と nnue-wasm の版は `YANEURAOU_REF` と `NNUE_WASM_REF` に残る。`VERSION` で指定できる

## 配布

```bash
scripts/deploy-engine.sh
```

1. ビルドして、画像のバケット（`<app_name>-images`）の `engine/<版>/` にアップロードする。公開済みの版は上書きしない
2. フロントの `ENGINE_VERSION`（`src/features/playbook/engine/engineAssets.ts`）をその版にしてデプロイすると切り替わる
3. フロントの `/licenses` のビルド手順のリンク（`src/features/legal/templates/LicensesTemplate.tsx` の `ENGINE_BUILD_COMMIT`）を、版名のコミットの完全な SHA（`git rev-parse <短縮 SHA>`）にする。`YANEURAOU_REF` と `NNUE_WASM_REF` も成果物の同名のファイルの値に合わせる

- 版ごとにパスを分けて中身を変えないので、`Cache-Control: public, max-age=31536000, immutable` で配る
- `.wasm` は `Content-Type: application/wasm` で置く（ストリーミングでコンパイルするため）
- 研究盤は COEP: require-corp でクロスオリジン分離するので、CloudFront が `Cross-Origin-Resource-Policy: cross-origin` と CORS のヘッダを付ける（`infrastruture/terraform/modules/image_delivery/edge`）

## 手元で試す

アップロード前の成果物は、フロントの `public/` 配下に置き、`NEXT_PUBLIC_ENGINE_BASE_URL` で配信元を差し替えて試す。`public/engine-local/` は Git 管理外。

```bash
cp -r nari-note-engine/build/engine/<版> nari-note-frontend/public/engine-local
# nari-note-frontend で実行
NEXT_PUBLIC_ENGINE_BASE_URL=/engine-local npm run dev
```

## ブラウザでの動かし方

- 研究盤は `public/engine/yaneuraou-host.js`（クラシック Worker）を作り、Worker が CDN から `yaneuraou.js`・`yaneuraou.worker.js`・`yaneuraou.wasm`・評価関数を取得する
- 探索スレッドの Worker は別オリジンの URL からは作れないので、取得したスクリプトを Blob URL にして渡す
- 評価関数は emscripten の仮想ファイルシステムの `/eval` に書き込み、`EvalDir` に絶対パスで指定する（相対パスだと `progress.bin` を見つけられない）
- オプション: `Threads` は端末のコア数から 1 引いた数（1〜4）、`USI_Hash 64`、`FV_SCALE 24`（つようら王の作者が示す最適値）、`PvInterval 0`、`ConsiderationMode true`、定跡なし
- 解析時間は研究盤で選ぶ（5 秒・10 秒・30 秒・60 秒・無制限）。局面を移るか設定を変えると、読みかけの解析は `stop` で止める

## ライセンス

- やねうら王と nnue-wasm は GPLv3。ソースの入手先（それぞれのリポジトリと固定した版）、やねうら王への変更、ビルド手順をフロントの `/licenses` に載せている
- 評価関数は MIT License。許諾文を成果物に同梱し、`/licenses` にも載せている

## 参考

- [やねうら王](https://github.com/yaneurao/YaneuraOu)
- [nnue-wasm](https://github.com/doguto/nnue-wasm)
- [つようら王11mini/micro の公開（pixivFANBOX）](https://yaneurao.fanbox.cc/posts/12761272)

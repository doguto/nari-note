import { NarinoteMarkdown } from '@/components/molecules/NarinoteMarkdown';

const YANEURAOU_REF = 'c046f30bef11527c84fd04a1ead5a47abfa910c8';
// ENGINE_VERSION の版をビルドした nari-note のコミット。配っている成果物と同じビルド手順を指す
const ENGINE_BUILD_COMMIT = 'a572de465b06c26a0463f693963a24f702b2cf5f';

const licensesContent = `
# ライセンス

なりノートのマイ定跡の研究盤では、次のソフトウェアをブラウザ内で動かしています。

---

## やねうら王

- 作者: やねうらお
- ライセンス: [GNU General Public License v3.0](https://www.gnu.org/licenses/gpl-3.0.html)
- ソースコード: [yaneurao/YaneuraOu（${YANEURAOU_REF.slice(0, 7)}）](https://github.com/yaneurao/YaneuraOu/tree/${YANEURAOU_REF})
- ビルド手順: [nari-note-engine/scripts/build-wasm.sh](https://github.com/doguto/nari-note/blob/${ENGINE_BUILD_COMMIT}/nari-note-engine/scripts/build-wasm.sh)

上記のソースコードを改変せずに WebAssembly 向けにビルドして配布しています。

---

## つようら王11mini / つようら王11micro（評価関数）

- 作者: やねうらお
- 配布元: [やねうら王 News Letter（2026年10月14日）](https://www.fanbox.cc/@yaneurao/posts/12761272)

\`\`\`
MIT License

Copyright (c) 2026 yaneurao

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
\`\`\`
`;

export function LicensesTemplate() {
  return (
    <div className="max-w-3xl mx-auto bg-white rounded-lg shadow p-8">
      <NarinoteMarkdown content={licensesContent} className="prose prose-slate max-w-none" />
    </div>
  );
}

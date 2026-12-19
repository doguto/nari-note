#!/bin/bash
# ブラウザで動かすやねうら王を、評価関数のアーキテクチャごとに emscripten でビルドし、評価関数とライセンスを並べて build/engine/<版>/ に置く
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
# フロントの ANALYSIS_ENGINES の id と同じ名前にする。NNUE のアーキテクチャはビルド時に埋め込むので、評価関数ごとにビルドする
ENGINES="tsuyouraou-mini:SFNN_ka2_4096_8_64_progress8 tsuyouraou-micro:SFNN_ka2_2048_8_64_progress8"
# ビルドする日によって評価値が変わらないよう版を固定し、上げるときはここを書き換える
YANEURAOU_REF="${YANEURAOU_REF:-c046f30bef11527c84fd04a1ead5a47abfa910c8}"
EMSDK_IMAGE="emscripten/emsdk:3.1.43"
# 上流の既定の 32 だと起動時に Worker を 32 個作るので、フロントが使うスレッド数の上限に余裕を足した数にする
PTHREAD_POOL_SIZE=8
# フロントの /licenses がこの版のコミットのビルド手順を指すので、やねうら王ではなく nari-note のコミットで名前を付ける
VERSION="${VERSION:-$(date +%Y%m%d)-$(git -C "${ROOT}" rev-parse --short=7 HEAD)}"
OUT_DIR="${ROOT}/build/engine/${VERSION}"

# SFNN の progress 付きのアーキテクチャは、nn.bin と同じ場所に progress.bin が無いと読み込めない
for entry in ${ENGINES}; do
  for file in nn.bin progress.bin LICENSE; do
    eval_file="${ROOT}/engine/${entry%%:*}/eval/${file}"
    if [[ ! -f "${eval_file}" ]]; then
      echo "Error: 評価関数が見つかりません: ${eval_file}" >&2
      exit 1
    fi
  done
done

rm -rf "${OUT_DIR}"
mkdir -p "${OUT_DIR}"

# Git Bash では -v のパスを Windows 形式で渡す
to_host_path() {
  if command -v cygpath >/dev/null 2>&1; then cygpath -w "$1"; else echo "$1"; fi
}

MSYS_NO_PATHCONV=1 docker run --rm --platform linux/amd64 \
  --entrypoint /bin/bash \
  -e YANEURAOU_REF="${YANEURAOU_REF}" \
  -e ENGINES="${ENGINES}" \
  -e PTHREAD_POOL_SIZE="${PTHREAD_POOL_SIZE}" \
  -v "$(to_host_path "${ROOT}"):/work:ro" \
  -v "$(to_host_path "${OUT_DIR}"):/out" \
  "${EMSDK_IMAGE}" -c '
set -euo pipefail

# --branch はコミット SHA を受け付けないので、fetch で取得する
git init --quiet /tmp/yaneuraou
git -C /tmp/yaneuraou fetch --quiet --depth 1 https://github.com/yaneurao/YaneuraOu.git "${YANEURAOU_REF}"
git -C /tmp/yaneuraou checkout --quiet FETCH_HEAD
sed -i "s/PTHREAD_POOL_SIZE=32/PTHREAD_POOL_SIZE=${PTHREAD_POOL_SIZE}/" /tmp/yaneuraou/source/Makefile
grep -q "PTHREAD_POOL_SIZE=${PTHREAD_POOL_SIZE}" /tmp/yaneuraou/source/Makefile

for entry in ${ENGINES}; do
  name="${entry%%:*}"
  arch="${entry#*:}"
  echo "Build: ${name} (${arch})"
  make -C /tmp/yaneuraou/source clean >/dev/null
  mkdir -p /tmp/build
  # 未知のアーキテクチャのヘッダーは Python で生成される
  make -C /tmp/yaneuraou/source -j"$(nproc)" tournament COMPILER=em++ TARGET_CPU=WASM PYTHON=python3 \
    YANEURAOU_EDITION="YANEURAOU_ENGINE_${arch}" TARGET=/tmp/build/yaneuraou.js \
    EM_EXPORT_NAME=YaneuraOu EM_INITIAL_MEMORY_SIZE=167772160 >/dev/null
  mkdir -p "/out/${name}"
  cp /tmp/build/yaneuraou.js /tmp/build/yaneuraou.wasm "/out/${name}/"
  # pthread 用の Worker のスクリプトは emscripten の版によって別ファイルになる
  if [[ -f /tmp/build/yaneuraou.worker.js ]]; then cp /tmp/build/yaneuraou.worker.js "/out/${name}/"; fi
  cp /work/engine/${name}/eval/nn.bin /work/engine/${name}/eval/progress.bin "/out/${name}/"
  cp /work/engine/${name}/eval/LICENSE "/out/${name}/EVAL_LICENSE"
  rm -rf /tmp/build
done
cp /tmp/yaneuraou/Copying.txt /out/YANEURAOU_LICENSE 2>/dev/null || cp /tmp/yaneuraou/LICENSE /out/YANEURAOU_LICENSE
echo "${YANEURAOU_REF}" > /out/YANEURAOU_REF
'

echo "Built: ${OUT_DIR}"
ls -la "${OUT_DIR}"/*

#!/bin/bash
# 評価関数の計算を nnue-wasm に差し替えたやねうら王を、評価関数のアーキテクチャごとに emscripten でビルドし、評価関数とライセンスを並べて build/engine/<版>/ に置く
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
# フロントの ANALYSIS_ENGINES の id と同じ名前にする。NNUE のアーキテクチャはビルド時に埋め込むので、評価関数ごとにビルドする
ENGINES="tsuyouraou-mini:ka2_4096_8_64 tsuyouraou-micro:ka2_2048_8_64"
# ビルドする日によって評価値が変わらないよう版を固定し、上げるときはここを書き換える。やねうら王の版は nnue-wasm の integrations/yaneuraou/YANEURAOU_REF で決まる
NNUE_WASM_REF="${NNUE_WASM_REF:-73261bc2251d2ace1ffe02c0c6b56cfcc272d1db}"
RUST_VERSION="1.100.1"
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
  -e NNUE_WASM_REF="${NNUE_WASM_REF}" \
  -e RUST_VERSION="${RUST_VERSION}" \
  -e ENGINES="${ENGINES}" \
  -e PTHREAD_POOL_SIZE="${PTHREAD_POOL_SIZE}" \
  -v "$(to_host_path "${ROOT}"):/work:ro" \
  -v "$(to_host_path "${OUT_DIR}"):/out" \
  "${EMSDK_IMAGE}" -c '
set -euo pipefail

# --branch はコミット SHA を受け付けないので、fetch で取得する
git init --quiet /tmp/nnue-wasm
git -C /tmp/nnue-wasm fetch --quiet --depth 1 https://github.com/doguto/nnue-wasm.git "${NNUE_WASM_REF}"
git -C /tmp/nnue-wasm checkout --quiet FETCH_HEAD
integration=/tmp/nnue-wasm/integrations/yaneuraou
"${integration}/fetch.sh" /tmp/yaneuraou
sed -i "s/PTHREAD_POOL_SIZE=32/PTHREAD_POOL_SIZE=${PTHREAD_POOL_SIZE}/" /tmp/yaneuraou/source/Makefile
grep -q "PTHREAD_POOL_SIZE=${PTHREAD_POOL_SIZE}" /tmp/yaneuraou/source/Makefile

curl -fsSL -o /tmp/rustup-init https://static.rust-lang.org/rustup/dist/x86_64-unknown-linux-gnu/rustup-init
chmod +x /tmp/rustup-init
/tmp/rustup-init -y --quiet --profile minimal --default-toolchain "${RUST_VERSION}" --no-modify-path
"${HOME}/.cargo/bin/cargo" install --quiet --locked --root /tmp/cargo --path /tmp/nnue-wasm/nnue-wasm-compiler

for entry in ${ENGINES}; do
  name="${entry%%:*}"
  network="${entry#*:}"
  echo "Build: ${name} (${network})"
  mkdir -p /tmp/generated
  /tmp/cargo/bin/nnue-wasm-compiler "/tmp/nnue-wasm/nnue-wasm-compiler/specs/${network}.nnue" \
    --net "/work/engine/${name}/eval/nn.bin" --target simd128 --namespace nnue_wasm_net -o /tmp/generated/nnue_wasm_net.h
  make -C /tmp/yaneuraou/source clean >/dev/null
  mkdir -p /tmp/build
  # 未知のアーキテクチャのヘッダーは Python で生成される
  make -C /tmp/yaneuraou/source -j"$(nproc)" tournament COMPILER=em++ TARGET_CPU=WASM PYTHON=python3 \
    YANEURAOU_EDITION="YANEURAOU_ENGINE_SFNN_${network}_progress8" TARGET=/tmp/build/yaneuraou.js \
    EM_EXPORT_NAME=YaneuraOu EM_INITIAL_MEMORY_SIZE=167772160 \
    EXTRA_CPPFLAGS="-DUSE_NNUE_WASM -I/tmp/generated -I${integration}/include -I/tmp/nnue-wasm/nnue-wasm-runtime/include" >/dev/null
  mkdir -p "/out/${name}"
  cp /tmp/build/yaneuraou.js /tmp/build/yaneuraou.wasm "/out/${name}/"
  # pthread 用の Worker のスクリプトは emscripten の版によって別ファイルになる
  if [[ -f /tmp/build/yaneuraou.worker.js ]]; then cp /tmp/build/yaneuraou.worker.js "/out/${name}/"; fi
  cp /work/engine/${name}/eval/nn.bin /work/engine/${name}/eval/progress.bin "/out/${name}/"
  cp /work/engine/${name}/eval/LICENSE "/out/${name}/EVAL_LICENSE"
  rm -rf /tmp/build /tmp/generated
done
cp /tmp/yaneuraou/Copying.txt /out/YANEURAOU_LICENSE 2>/dev/null || cp /tmp/yaneuraou/LICENSE /out/YANEURAOU_LICENSE
cp "${integration}/YANEURAOU_REF" /out/YANEURAOU_REF
cp /tmp/nnue-wasm/LICENSE /out/NNUE_WASM_LICENSE
echo "${NNUE_WASM_REF}" > /out/NNUE_WASM_REF
'

echo "Built: ${OUT_DIR}"
ls -la "${OUT_DIR}"/*

#!/bin/bash
# ブラウザで動かす将棋エンジンをビルドし、画像 CDN のバケットの engine/<版>/ に置く。
# 置いた版はフロントの ENGINE_VERSION（src/features/playbook/engine/engineAssets.ts）で切り替える
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
ENGINE_DIR="${REPO_ROOT}/nari-note-engine"

# shellcheck source=lib/aws.sh
source "${SCRIPT_DIR}/lib/aws.sh"

S3_BUCKET="${S3_BUCKET:-${APP_NAME}-images}"
# 版ごとにパスを分けて中身を変えないので、ブラウザと CDN に長くキャッシュさせる
CACHE_CONTROL="public, max-age=31536000, immutable"

echo "[1/2] ビルド中..."
VERSION="${VERSION:-$(date +%Y%m%d)-$(git -C "${REPO_ROOT}" rev-parse --short=7 HEAD)}"
VERSION="${VERSION}" "${ENGINE_DIR}/scripts/build-wasm.sh"
BUILD_DIR="${ENGINE_DIR}/build/engine/${VERSION}"

if aws_cli s3 ls "s3://${S3_BUCKET}/engine/${VERSION}/" >/dev/null 2>&1; then
  echo "Error: s3://${S3_BUCKET}/engine/${VERSION}/ は既にあります。公開済みの版は上書きせず、VERSION を変えてください" >&2
  exit 1
fi

echo "[2/2] s3://${S3_BUCKET}/engine/${VERSION}/ にアップロード中..."
# .wasm は application/wasm でないとストリーミングでコンパイルできないので、拡張子ごとに Content-Type を指定する
aws_cli s3 cp "${BUILD_DIR}" "s3://${S3_BUCKET}/engine/${VERSION}/" --recursive --no-progress \
  --exclude "*.wasm" --cache-control "${CACHE_CONTROL}"
aws_cli s3 cp "${BUILD_DIR}" "s3://${S3_BUCKET}/engine/${VERSION}/" --recursive --no-progress \
  --exclude "*" --include "*.wasm" --content-type "application/wasm" --cache-control "${CACHE_CONTROL}"

echo ""
echo "=== アップロード完了 ==="
echo "  版: ${VERSION}"
echo "  フロントの ENGINE_VERSION をこの版にしてデプロイすると切り替わります"

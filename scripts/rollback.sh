#!/bin/bash
# Blue/Green の待機系 (直前のバージョン) へ nginx の向き先を戻す
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"

# shellcheck source=lib/aws.sh
source "${SCRIPT_DIR}/lib/aws.sh"
# shellcheck source=lib/ssm.sh
source "${SCRIPT_DIR}/lib/ssm.sh"

INSTANCE_ID=$(resolve_instance_id)

echo "=== nari-note-backend ロールバック (SSM Run Command: ${INSTANCE_ID}) ==="
ssm_run "${INSTANCE_ID}" "rollback" \
  "/usr/local/bin/nari-note-deploy rollback && /usr/local/bin/nari-note-deploy status"

# shellcheck shell=bash
# デプロイ系スクリプトの共通設定。scripts/.env があれば読み込み、aws-vault 経由で AWS CLI を呼ぶ aws_cli を定義する

ENV_FILE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/.env"
if [[ -f "${ENV_FILE}" ]]; then
  # shellcheck disable=SC1090
  source "${ENV_FILE}"
fi

APP_NAME="${APP_NAME:-nari-note}"
AWS_REGION="ap-northeast-1"
AWS_VAULT_PROFILE="${AWS_VAULT_PROFILE:-narinote}"

aws_cli() {
  aws-vault exec "${AWS_VAULT_PROFILE}" -- aws --region "${AWS_REGION}" "$@"
}

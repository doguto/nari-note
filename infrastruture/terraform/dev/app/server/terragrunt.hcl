include "root" {
  path = find_in_parent_folders("root.hcl")
}

terraform {
  source = "${get_repo_root()}/infrastruture/terraform/modules/app/server"
}

dependencies {
  paths = [
    "../../network/vpc",
    "../../network/gateway",
    "../../deploy/bucket",
    "../../db/backup",
    "../secret",
    "../../db/secret",
    "../../image_delivery/storage"
  ]
}

inputs = {
  # dev 用の API ドメインは無く、prod と同じ server_name で待ち受ける
  api_domain = "api.nari-note.com"
  # dev にはアラーム (app/observer) が無いため送らない
  enable_db_health_check = false
}

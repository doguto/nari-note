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
  api_domain = "api.nari-note.com"
}

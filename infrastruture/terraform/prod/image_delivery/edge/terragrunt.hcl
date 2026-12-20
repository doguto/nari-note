include "root" {
  path = find_in_parent_folders("root.hcl")
}

terraform {
  source = "${get_repo_root()}/infrastruture/terraform/modules/image_delivery/edge"
}

dependencies {
  paths = [
    "../storage",
    "../cert"
  ]
}

inputs = {
  domain_name = "image.nari-note.com"
}

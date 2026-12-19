locals {
  env = read_terragrunt_config(find_in_parent_folders("env.hcl"))

  aws_region = "ap-northeast-1"
  app_name   = local.env.locals.app_name
  env_name   = local.env.locals.env_name
  s3_bucket  = "nari-note-terraform"

  template_dir = "${get_repo_root()}/infrastruture/terraform/terragrunt-template"
}

remote_state {
  backend = "s3"

  generate = {
    path      = "backend.tf"
    if_exists = "overwrite"
  }

  # <env_name>/<group>/<unit> は root.hcl からユニットまでの相対パスと同じなので、環境のディレクトリ名は env_name と揃える
  config = {
    bucket       = local.s3_bucket
    key          = "${path_relative_to_include()}/terraform.tfstate"
    region       = local.aws_region
    use_lockfile = true
  }
}

generate "provider" {
  path      = "provider.tf"
  if_exists = "overwrite"
  contents = templatefile("${local.template_dir}/provider.tf.tpl", {
    aws_region = local.aws_region
  })
}

generate "terraform" {
  path      = "terraform.tf"
  if_exists = "overwrite"
  contents = templatefile("${local.template_dir}/terraform.tf.tpl", {
    terraform_version    = trimspace(file("${get_repo_root()}/infrastruture/terraform/.terraform-version"))
    aws_provider_version = "6.31.0"
  })
}

inputs = {
  region            = local.aws_region
  env_name          = local.env_name
  app_name          = local.app_name
  state_bucket_name = local.s3_bucket
}

terraform {
  required_version = "1.14.6"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "6.31.0"
    }
  }

  backend "s3" {
    bucket       = "nari-note-terraform"
    key          = "budget/terraform.tfstate"
    region       = "ap-northeast-1"
    use_lockfile = true
  }
}

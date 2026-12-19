resource "aws_s3_bucket" "backend" {
  bucket = "nari-note-terraform"

  # 全環境の state を置くので、中身ごと消えないようにする
  force_destroy = false

  lifecycle {
    prevent_destroy = true
  }
}

resource "aws_s3_bucket_versioning" "backend_versioning" {
  bucket = aws_s3_bucket.backend.id

  versioning_configuration {
    mfa_delete = "Disabled"
    status     = "Enabled"
  }
}

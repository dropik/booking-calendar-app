# The pipeline writes the files, not Terraform:
#   versions/<commit>/...  one complete build per version, never changed or deleted
#   config.js              settings of this environment, shared by all versions
#   index.html             copy of the live version's index.html: replacing it switches version
resource "aws_s3_bucket" "app" {
  # Bucket names are global across AWS, so Terraform generates the rest of the name.
  bucket_prefix = "${local.prefix}-"
}

resource "aws_s3_bucket_public_access_block" "app" {
  bucket = aws_s3_bucket.app.id

  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

# SSE-S3 is enough: every file is served to the public anyway, so a customer-managed KMS key adds
# cost only.
#trivy:ignore:AVD-AWS-0132
resource "aws_s3_bucket_server_side_encryption_configuration" "app" {
  bucket = aws_s3_bucket.app.id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

# Keeps what is overwritten or deleted by mistake. Only index.html and config.js are ever
# replaced, so the old copies take no space worth a cleanup rule.
resource "aws_s3_bucket_versioning" "app" {
  bucket = aws_s3_bucket.app.id

  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_policy" "app" {
  bucket = aws_s3_bucket.app.id

  # Without s3:ListBucket, S3 answers 403 instead of 404 for a missing file. The distribution
  # handles both.
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Sid       = "ReadFromDistribution"
      Effect    = "Allow"
      Principal = { Service = "cloudfront.amazonaws.com" }
      Action    = "s3:GetObject"
      Resource  = "${aws_s3_bucket.app.arn}/*"
      Condition = {
        StringEquals = {
          "AWS:SourceArn" = aws_cloudfront_distribution.app.arn
        }
      }
    }]
  })

  depends_on = [aws_s3_bucket_public_access_block.app]
}

terraform {
  required_version = ">= 1.11"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }

  # The bucket is passed to `terraform init` with -backend-config="bucket=...". The deploy role
  # (terraform/bootstrap in the repository of the API) can access only this key, so change both
  # together.
  backend "s3" {
    key          = "frontend/terraform.tfstate"
    region       = "eu-central-1"
    use_lockfile = true
    encrypt      = true
  }
}

provider "aws" {
  region = var.aws_region

  default_tags {
    tags = local.tags
  }
}

# CloudFront takes certificates only from this region.
provider "aws" {
  alias  = "us_east_1"
  region = "us-east-1"

  default_tags {
    tags = local.tags
  }
}

locals {
  # The deploy role can manage only buckets whose name starts with this prefix, so change both
  # together.
  prefix = "booking-calendar-app"

  tags = {
    Project     = local.prefix
    Environment = var.environment
    ManagedBy   = "terraform"
  }
}

# The custom domain takes several applies, because its DNS records are added by hand and the name
# may still be in use by a distribution of another account. No apply waits for DNS. README.md has
# the whole procedure:
# 1. app_domain_name creates the certificate and outputs its validation record;
# 2. the first apply after the certificate is issued attaches it to the distribution;
# 3. move-domain.sh moves the name from the other distribution, if there is one;
# 4. attach_app_domain adds the name to the distribution, or records that the move did.

resource "aws_acm_certificate" "app" {
  provider = aws.us_east_1
  count    = var.app_domain_name != null ? 1 : 0

  domain_name       = var.app_domain_name
  validation_method = "DNS"

  lifecycle {
    create_before_destroy = true
  }
}

locals {
  # False also without a certificate.
  certificate_issued = one(aws_acm_certificate.app[*].status) == "ISSUED"
}

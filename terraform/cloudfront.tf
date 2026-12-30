locals {
  origin_id = "s3-app"

  # Policies managed by AWS, with the same IDs in every account. They are not looked up by name,
  # because the deploy role can not list policies.
  # https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/using-managed-cache-policies.html
  caching_optimized_policy_id = "658327ea-f89d-4fab-a63d-7e88639e58f6"
  caching_disabled_policy_id  = "4135ea2d-6df8-44a3-9df3-4b5a84be39ad"

  api_origin = regex("^https://[^/]+", var.api_url)
}

resource "aws_cloudfront_origin_access_control" "app" {
  name                              = local.prefix
  description                       = "Access of the booking calendar distribution to its bucket"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

# Applies to every version in the bucket, also to the one a rollback returns to. So only add to
# what is allowed, and remove it in a later version, once no version to return to needs it.
resource "aws_cloudfront_response_headers_policy" "app" {
  name    = "${local.prefix}-security-headers"
  comment = "Security headers of the booking calendar"

  security_headers_config {
    # Other names under the same domain are not ours to decide for, so neither subdomains nor
    # preload.
    strict_transport_security {
      access_control_max_age_sec = 31536000
      include_subdomains         = false
      preload                    = false
      override                   = true
    }

    content_type_options {
      override = true
    }

    frame_options {
      frame_option = "DENY"
      override     = true
    }

    referrer_policy {
      referrer_policy = "strict-origin-when-cross-origin"
      override        = true
    }

    # - Inline styles: Material UI (emotion) adds its styles to the page while it runs.
    # - data: small fonts and images that the build puts inside the CSS and JavaScript files.
    # - The PDF downloaded through a blob: URL needs nothing here, because a download from a link
    #   is not covered by the policy. Showing it in a frame would need frame-src blob:.
    content_security_policy {
      content_security_policy = join("; ", [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self' 'unsafe-inline'",
        "font-src 'self' data:",
        "img-src 'self' data:",
        "connect-src 'self' ${local.api_origin}",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'none'",
      ])
      override = true
    }
  }
}

# No web application firewall: it only serves public static files, and the API, which holds the
# data, is not behind it.
#trivy:ignore:AVD-AWS-0011
resource "aws_cloudfront_distribution" "app" {
  enabled             = true
  is_ipv6_enabled     = true
  http_version        = "http2and3"
  price_class         = "PriceClass_100"
  comment             = "Booking calendar (${var.environment})"
  default_root_object = "index.html"
  aliases             = var.attach_app_domain ? [var.app_domain_name] : []

  origin {
    domain_name              = aws_s3_bucket.app.bucket_regional_domain_name
    origin_id                = local.origin_id
    origin_access_control_id = aws_cloudfront_origin_access_control.app.id
  }

  # index.html and config.js: always read from the bucket, so that replacing them has effect at
  # once.
  default_cache_behavior {
    target_origin_id           = local.origin_id
    allowed_methods            = ["GET", "HEAD"]
    cached_methods             = ["GET", "HEAD"]
    viewer_protocol_policy     = "redirect-to-https"
    compress                   = true
    cache_policy_id            = local.caching_disabled_policy_id
    response_headers_policy_id = aws_cloudfront_response_headers_policy.app.id
  }

  # The files of a version never change. They are kept for as long as their Cache-Control says.
  ordered_cache_behavior {
    path_pattern               = "/versions/*"
    target_origin_id           = local.origin_id
    allowed_methods            = ["GET", "HEAD"]
    cached_methods             = ["GET", "HEAD"]
    viewer_protocol_policy     = "redirect-to-https"
    compress                   = true
    cache_policy_id            = local.caching_optimized_policy_id
    response_headers_policy_id = aws_cloudfront_response_headers_policy.app.id
  }

  # Unknown paths are pages of the app, which reads the path itself. CloudFront would remember for
  # 10 seconds that a file is missing; 0 is the least it accepts, and S3 origins get 1 second.
  dynamic "custom_error_response" {
    for_each = [403, 404]

    content {
      error_code            = custom_error_response.value
      response_code         = 200
      response_page_path    = "/index.html"
      error_caching_min_ttl = 0
    }
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  # The certificate is attached as soon as it is issued, before the domain: the domain can be moved
  # only to a distribution that already has a certificate for it.
  viewer_certificate {
    cloudfront_default_certificate = !local.certificate_issued
    acm_certificate_arn            = local.certificate_issued ? aws_acm_certificate.app[0].arn : null
    ssl_support_method             = local.certificate_issued ? "sni-only" : null
    minimum_protocol_version       = local.certificate_issued ? "TLSv1.2_2021" : "TLSv1"
  }

  lifecycle {
    # Fails at once instead of waiting for DNS, as aws_acm_certificate_validation would.
    precondition {
      condition     = !var.attach_app_domain || local.certificate_issued
      error_message = "The certificate is not issued yet. Add the app_certificate_validation_record output to DNS, wait until ACM shows the certificate as issued in us-east-1, then set attach_app_domain."
    }
  }
}

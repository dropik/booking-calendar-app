output "app_url" {
  description = "Address of the app: the custom domain once it is attached, the CloudFront address before that"
  value       = var.attach_app_domain ? "https://${var.app_domain_name}" : "https://${aws_cloudfront_distribution.app.domain_name}"
}

output "cloudfront_url" {
  description = "CloudFront address of the app. Works whatever the state of the custom domain and its DNS."
  value       = "https://${aws_cloudfront_distribution.app.domain_name}"
}

output "distribution_id" {
  description = "ID of the CloudFront distribution"
  value       = aws_cloudfront_distribution.app.id
}

output "bucket_name" {
  description = "Name of the bucket with the files of the app"
  value       = aws_s3_bucket.app.id
}

output "app_certificate_validation_record" {
  description = "DNS record that validates the certificate (null without app_domain_name). Keep it in DNS: renewals need it too."
  value = var.app_domain_name == null ? null : one([
    for option in aws_acm_certificate.app[0].domain_validation_options : {
      name  = option.resource_record_name
      type  = option.resource_record_type
      value = option.resource_record_value
    }
  ])
}

output "app_domain_move_record" {
  description = "DNS record that allows moving the domain here from another AWS account (null without app_domain_name). Only for the move."
  value = var.app_domain_name == null ? null : {
    name  = "_${var.app_domain_name}"
    type  = "TXT"
    value = aws_cloudfront_distribution.app.domain_name
  }
}

output "app_domain_record" {
  description = "DNS record that points the custom domain to the app (null until attach_app_domain is set)"
  value = var.attach_app_domain ? {
    name  = var.app_domain_name
    type  = "CNAME"
    value = aws_cloudfront_distribution.app.domain_name
  } : null
}

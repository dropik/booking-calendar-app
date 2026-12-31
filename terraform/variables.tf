variable "environment" {
  description = "Deployment environment (dev or prod)"
  type        = string

  validation {
    condition     = contains(["dev", "prod"], var.environment)
    error_message = "Environment must be 'dev' or 'prod'."
  }
}

variable "aws_region" {
  description = "AWS region of the bucket"
  type        = string
  default     = "eu-central-1"
}

variable "api_url" {
  description = "Address of the API. The app may connect only to its origin; a path is accepted and ignored."
  type        = string

  # Strict, because the origin becomes part of the content security policy.
  validation {
    condition     = can(regex("^https://[a-z0-9-]+(\\.[a-z0-9-]+)+(:[0-9]+)?(/[A-Za-z0-9._~/-]*)?$", var.api_url))
    error_message = "The API URL must be an https address such as https://api.example.com/api/v1, with the host in lowercase."
  }
}

variable "app_domain_name" {
  description = "Custom domain name of the app, such as app.example.com. Creates its certificate. Null for no custom domain."
  type        = string
  default     = null

  validation {
    condition     = var.app_domain_name == null || can(regex("^[a-z0-9-]+(\\.[a-z0-9-]+)+$", var.app_domain_name))
    error_message = "The domain name must be a lowercase name such as app.example.com, without a scheme or trailing dot."
  }
}

variable "attach_app_domain" {
  description = "Whether to serve the app on app_domain_name. Set it to true only after the certificate is attached, see README.md."
  type        = bool
  default     = false

  validation {
    condition     = !var.attach_app_domain || var.app_domain_name != null
    error_message = "Setting attach_app_domain requires app_domain_name."
  }
}

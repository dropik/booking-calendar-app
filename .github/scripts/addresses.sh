#!/usr/bin/env bash
# Prints the address of the deployed app and the DNS records to add by hand, as Markdown.
# shellcheck disable=SC2016 # the backticks are Markdown
set -euo pipefail

show() { terraform -chdir=terraform output -json "$1" 2>/dev/null | jq -r "$2" 2>/dev/null || true; }
record='select(. != null) | "| \(.type) | `\(.name)` | `\(.value)` |'

echo "App: $(show app_url .)"
attached=false
if [ "$(show app_url .)" != "$(show cloudfront_url .)" ]; then
  attached=true
  printf '\nCloudFront: %s\n' "$(show cloudfront_url .)"
fi
records=$(
  show app_certificate_validation_record "$record validates the certificate |\""
  [ "$attached" = true ] || show app_domain_move_record "$record only while the domain moves here |\""
  show app_domain_record "$record points the domain to the app |\""
)
if [ -n "$records" ]; then
  printf '\nDNS records:\n\n| Type | Name | Value | |\n| --- | --- | --- | --- |\n%s\n' "$records"
fi

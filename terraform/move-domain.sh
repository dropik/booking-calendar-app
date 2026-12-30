#!/usr/bin/env bash
# Moves the domain of the app to a CloudFront distribution from the one that serves it now, also in
# another AWS account, while both keep answering. See README.md for the steps around it.
#
#   move-domain.sh --domain <name> --distribution <id> --profile <profile> [--apply]
#
# --distribution is the one that receives the domain, and --profile an administrator of ITS account.
# So the same command moves in both directions: moving back means naming the old distribution and
# a profile of the old account.
#
# Without --apply it only reads, and shows what it would do.
set -euo pipefail

usage() {
  sed -n '5p' "$0" | sed 's/^# */usage: /' >&2
  exit 2
}

fail() {
  echo "ERROR: $*" >&2
  exit 1
}

warn() {
  echo "WARNING: $*" >&2
}

domain="" distribution="" profile="" apply=false
while [ $# -gt 0 ]; do
  case "$1" in
    --domain | --distribution | --profile)
      [ -n "${2:-}" ] || usage
      declare "${1#--}=$2"
      shift 2
      ;;
    --apply)
      apply=true
      shift
      ;;
    *) usage ;;
  esac
done
[ -n "$domain" ] && [ -n "$distribution" ] && [ -n "$profile" ] || usage

# CloudFront and its certificates are managed in us-east-1, whatever the region of the profile.
# On Windows the AWS CLI ends its lines with a carriage return. An empty value is written as None.
aws_text() {
  aws "$@" --profile "$profile" --region us-east-1 --output text --no-cli-pager | tr -d '\r'
}

aws cloudfront update-domain-association --generate-cli-skeleton >/dev/null 2>&1 ||
  fail "this AWS CLI does not know 'cloudfront update-domain-association'. Update it to the latest version."

# --- The distribution that receives the domain ---

details=$(aws_text cloudfront get-distribution --id "$distribution" --query '[
  ETag,
  Distribution.DomainName,
  Distribution.Status,
  to_string(Distribution.DistributionConfig.Enabled),
  Distribution.DistributionConfig.ViewerCertificate.ACMCertificateArn
]') || fail "the distribution $distribution can not be read with the profile $profile."
read -r etag target status enabled certificate <<<"$details"
aliases=$(aws_text cloudfront get-distribution --id "$distribution" \
  --query Distribution.DistributionConfig.Aliases.Items | tr '\t' '\n')

echo "Domain:       $domain"
echo "Moves to:     $distribution ($target), profile $profile"

if grep -qxF "$domain" <<<"$aliases"; then
  echo "This distribution already has the domain. Nothing to do."
  exit 0
fi

[ "$enabled" = true ] || fail "the distribution is disabled."
[ "$status" = Deployed ] ||
  warn "the distribution is still being updated ($status). Unless this is urgent, wait until it is deployed."

# --- Its certificate ---

[ "$certificate" != None ] || fail "the distribution has no ACM certificate attached."
certificate_status=$(aws_text acm describe-certificate --certificate-arn "$certificate" \
  --query Certificate.Status)
names=$(aws_text acm describe-certificate --certificate-arn "$certificate" \
  --query Certificate.SubjectAlternativeNames | tr '\t' '\n')
echo "Certificate:  $certificate_status, for $(paste -sd ' ' <<<"$names")"
[ "$certificate_status" = ISSUED ] || fail "the certificate is not valid."
grep -qxF -e "$domain" -e "*.${domain#*.}" <<<"$names" || fail "the certificate does not cover $domain."

# --- Who has the domain now ---

# AWS shows only the last characters of the IDs of other accounts.
echo "In use by:"
aws_text cloudfront list-domain-conflicts --domain "$domain" \
  --domain-control-validation-resource "DistributionId=$distribution" \
  --query 'DomainConflicts[].[Domain, ResourceType, ResourceId, AccountId]' | sed 's/^/  /'

# --- The proof in DNS that the domain may move ---

# AWS makes the check that counts. This one can be wrong, because the resolver may still have an
# older answer, so it only warns: it must not stop an urgent move back.
txt=$(nslookup -type=TXT "_$domain" 2>/dev/null || true)
cname=$(nslookup -type=CNAME "$domain" 2>/dev/null || true)
if grep -qF "$target" <<<"$txt"; then
  echo "Proof in DNS: TXT record _$domain"
elif grep -qF "$target" <<<"$cname"; then
  echo "Proof in DNS: CNAME record $domain"
else
  warn "neither the TXT record _$domain nor the CNAME record $domain seems to point to $target. AWS refuses the move between accounts without one of them."
fi

# --- The move ---

# The ETag makes the move fail if the distribution has changed since it was read above.
move=(cloudfront update-domain-association --domain "$domain"
  --target-resource "DistributionId=$distribution" --if-match "$etag")

if [ "$apply" != true ]; then
  echo
  echo "Dry run, nothing was changed. With --apply it would run:"
  echo "  aws ${move[*]} --profile $profile"
  exit 0
fi

echo
echo "Moving at $(date -u +%H:%M:%S) UTC..."
aws_text "${move[@]}" --query '[Domain, ResourceId]' || fail "the move failed. Run this again without --apply to see which distribution has the domain."
echo "Moved. Waiting until every CloudFront location knows it..."
aws_text cloudfront wait distribution-deployed --id "$distribution"
echo "Deployed at $(date -u +%H:%M:%S) UTC. Now continue with the steps in README.md."

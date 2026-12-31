#!/usr/bin/env bash
# Adds a version to the bucket, next to the others. Nobody gets it until go-live.sh switches to it.
# Nothing is ever replaced or deleted: an older version can become live again.
# shellcheck disable=SC2016 # the backticks belong to the query
set -euo pipefail

site="${1:?usage: upload.sh <folder of the site> <bucket>}"
bucket="${2:?usage: upload.sh <folder of the site> <bucket>}"
commit=$("$(dirname "$0")/version-of.sh" "$site/index.html")
target="s3://$bucket/versions/$commit"

if [ "$(aws s3api list-objects-v2 --bucket "$bucket" --prefix "versions/$commit/index.html" --query 'length(Contents || `[]`)' --output text)" != 0 ]; then
  echo "Version $commit is already there."
  exit 0
fi

types=(
  "js=text/javascript; charset=utf-8" "css=text/css; charset=utf-8" "svg=image/svg+xml" "png=image/png" "ico=image/x-icon"
  "woff2=font/woff2"
  # the last one, because it tells that the version is complete
  "html=text/html; charset=utf-8"
)
known=()
for type in "${types[@]}"; do known+=(! -name "*.${type%%=*}"); done
if unknown=$(find "$site" -type f "${known[@]}") && [ -n "$unknown" ]; then
  printf '::error::upload.sh does not know the type of these files:\n%s\n' "$unknown"
  exit 1
fi
for type in "${types[@]}"; do
  aws s3 cp --only-show-errors --recursive "$site" "$target" --exclude "*" --include "*.${type%%=*}" \
    --content-type "${type#*=}" --cache-control "public, max-age=31536000, immutable"
done
echo "Added version $commit."

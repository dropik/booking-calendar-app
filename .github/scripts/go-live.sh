#!/usr/bin/env bash
# Makes a version of the bucket the live one, by replacing the index.html in the root, and tests it. The version that was live
# comes back by itself when the test fails.
# shellcheck disable=SC2016 # the backticks belong to the query
set -euo pipefail

usage="usage: go-live.sh <folder of the site> <config.js> <bucket> <address of the app>"
site="${1:?$usage}"
config="${2:?$usage}"
bucket="${3:?$usage}"
url="${4:?$usage}"
scripts=$(dirname "$0")
work=$(mktemp -d)

switch_to() {
  aws s3 cp --only-show-errors "$1" "s3://$bucket/index.html" --content-type "text/html; charset=utf-8" --cache-control no-cache
}

commit=$("$scripts/version-of.sh" "$site/index.html")
previous=""
if [ "$(aws s3api list-objects-v2 --bucket "$bucket" --prefix index.html --query 'length(Contents || `[]`)' --output text)" != 0 ]; then
  aws s3 cp --only-show-errors "s3://$bucket/index.html" "$work/index.html"
  previous=$("$scripts/version-of.sh" "$work/index.html")
fi
echo "Live until now: ${previous:-nothing}"

switch_to "$site/index.html"
echo "Live now: $commit"

if ! "$scripts/smoke-test.sh" "$url" "$site" "$config"; then
  if [ -z "$previous" ] || [ "$previous" = "$commit" ]; then
    echo "::error::The live version does not work, and there is no other one to go back to."
  else
    switch_to "$work/index.html"
    echo "::error::The new version does not work. The previous one is live again: $previous"
  fi
  exit 1
fi

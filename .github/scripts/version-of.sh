#!/usr/bin/env bash
# Prints the commit that an index.html belongs to.
set -euo pipefail

commit=$(sed -n 's/.*<meta name="version" content="\([0-9a-f]\{40\}\)".*/\1/p' "${1:?usage: version-of.sh <index.html>}")
if [ -z "$commit" ]; then
  echo "::error::index.html does not tell its version." >&2
  exit 1
fi
echo "$commit"

#!/usr/bin/env bash
# Builds what is deployed: one archive with the site and its checksum. It is the same for every environment.
set -euo pipefail

out="${1:?usage: package.sh <output folder>}"
: "${COMMIT:?is the commit of this version}"
mkdir -p "$out"

npm run build

# the addresses belong to config.js, which each deploy writes
if grep --recursive --files-with-matches montipallidi dist; then
  echo "::error::The package contains an address of one environment."
  exit 1
fi
tar --create --gzip --file "$out/site.tar.gz" --directory dist .
(cd "$out" && sha256sum site.tar.gz | tee site.tar.gz.sha256)

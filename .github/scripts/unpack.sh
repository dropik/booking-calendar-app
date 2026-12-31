#!/usr/bin/env bash
# Checks the package and extracts it to the folder "site" next to it.
set -euo pipefail

cd "${1:?usage: unpack.sh <folder of the package>}"
sha256sum --check --strict site.tar.gz.sha256
rm -rf site
mkdir site
tar --extract --gzip --file site.tar.gz --directory site

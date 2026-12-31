#!/usr/bin/env bash
# Checks that the address serves exactly the files of a version. A missing file gets index.html with status 200, so the content
# is compared and not only the status.
set -euo pipefail

usage="usage: smoke-test.sh <address of the app> <folder of the site> <config.js>"
url="${1:?$usage}"
site="${2:?$usage}"
config="${3:?$usage}"
attempts="${ATTEMPTS:-12}"
commit=$("$(dirname "$0")/version-of.sh" "$site/index.html")

serves() { curl --silent --fail --max-time 30 "$url/$1" | cmp --silent - "$2"; }

for ((attempt = 1; attempt <= attempts; attempt++)); do
  serves "" "$site/index.html" && break
  echo "Attempt $attempt: another page"
  if [ "$attempt" = "$attempts" ]; then
    echo "::error::$url does not serve version $commit."
    exit 1
  fi
  sleep 5
done

failed=0
check() {
  if ! serves "$1" "$2"; then
    echo "::error::/$1 is not what it should be."
    failed=1
  fi
}
check config.js "$config"
# a page of the app opened directly
check app/bookings "$site/index.html"
count=0
while IFS= read -r -d '' file; do
  check "versions/$commit/${file#"$site"/}" "$file"
  count=$((count + 1))
done < <(find "$site" -type f -print0)
[ "$failed" = 0 ] || exit 1
echo "$url serves version $commit: $count files are the same as in the package."

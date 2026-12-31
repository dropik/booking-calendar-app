#!/usr/bin/env bash
# Checks that the API is healthy and accepts requests of the app. It never calls anything that reaches the police, ISTAT or
# Iperbooking.
set -euo pipefail

api="${1:?usage: check-api.sh <address of the API> [<origin of the app>]}"
origin="${2:-}"
attempts="${ATTEMPTS:-6}"

for ((attempt = 1; attempt <= attempts; attempt++)); do
  # the first answer can take long, when no instance of the API is running
  answer=$(curl --silent --max-time 35 --write-out ' %{http_code}' "$(grep -oE '^https?://[^/]+' <<<"$api")/health" || true)
  [[ "$answer" == *'"database":"ok"'*' 200' ]] && break
  echo "Attempt $attempt: $answer"
  if [ "$attempt" = "$attempts" ]; then
    echo "::error::The API is not healthy."
    exit 1
  fi
  sleep 5
done
echo "The API is healthy."

[ -n "$origin" ] || exit 0
# what a browser asks before the first request of the app
allowed=$(curl --silent --max-time 35 --request OPTIONS --output /dev/null --dump-header - \
  --header "Origin: $origin" --header "Access-Control-Request-Method: GET" --header "Access-Control-Request-Headers: authorization" \
  "$api/floors" | tr -d '\r' | sed -n 's/^access-control-allow-origin: //Ip')
if [ "$allowed" != "$origin" ]; then
  echo "::error::The API does not accept requests from $origin."
  exit 1
fi
echo "The API accepts requests from $origin."

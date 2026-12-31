#!/usr/bin/env bash
# Prints the config.js of an environment, which all its versions share.
set -euo pipefail

jq --null-input --raw-output --arg apiUrl "${1:?usage: config.sh <address of the API>}" '"window.config = \({ $apiUrl });"'

#!/bin/sh
# Checks every script as the module it is.
cd "$(dirname "$0")/.." && for f in js/*.js; do node --input-type=module --check < "$f" || echo "$f"; done

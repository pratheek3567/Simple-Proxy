#!/bin/sh
# Starts Simple Proxy on macOS or Linux. Needs Node.js 18 or newer (https://nodejs.org).
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js is not installed. Get it from https://nodejs.org and run this again."
  exit 1
fi
npm install --omit=dev --no-audit --no-fund --loglevel=error
node server.js

#!/bin/sh
# Starts the page renderer on a Mac or Linux computer. Needs Node.js 18 or newer and Python 3.10 or newer.
cd "$(dirname "$0")" || exit 1
command -v node >/dev/null 2>&1 || { echo "Node.js is not installed. Get it from https://nodejs.org and run this again."; exit 1; }
exec node tools/start-renderer.js

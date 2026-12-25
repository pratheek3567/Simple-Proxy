#!/usr/bin/env bash
# Builds epoxy.js and epoxy.wasm: Epoxy (https://github.com/MercuryWorkshop/epoxy-tls, AGPL-3.0)
# at one fixed commit, with epoxy.patch. For Linux; needs git, curl, jq, clang and rustup.
# Use: bash build.sh [folder to work in]. The two files end up in out/ next to this script.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
commit=9cde724aea1a0f5e46b1c962b3d19ca1389af074
export RUSTUP_TOOLCHAIN=nightly-2026-10-22
work=${1:-$(mktemp -d)}
mkdir -p "$work/tools" && cd "$work"

rustup toolchain install "$RUSTUP_TOOLCHAIN" --profile minimal -c rust-src -t wasm32-unknown-unknown

get() { curl -sSL --retry 3 -o "$1" "$2" && echo "$3  $1" | sha256sum -c -; }
get wbg.tgz https://github.com/rustwasm/wasm-bindgen/releases/download/0.2.100/wasm-bindgen-0.2.100-x86_64-unknown-linux-musl.tar.gz \
  63d6a38deb65bd7023c02bdf382ab66b0d2c0241c8582fd3413b5a808b8aeb5b
get binaryen.tgz https://github.com/WebAssembly/binaryen/releases/download/version_133/binaryen-version_133-x86_64-linux.tar.gz \
  2dc9c7813f5375db93d96ead4b78222fcc3e2677bbb832297af4797782a37489
tar -xzf wbg.tgz -C tools --strip-components=1
mkdir -p tools/binaryen && tar -xzf binaryen.tgz -C tools/binaryen --strip-components=1
export PATH="$work/tools:$work/tools/binaryen/bin:$PATH"

git clone -q https://github.com/MercuryWorkshop/epoxy-tls src
cd src
git checkout -q "$commit"
git apply "$here/epoxy.patch"
cd client
# The version says that this isn't the original.
jq '.version += "+sp1"' package.json > p.json && mv p.json package.json
RELEASE=1 bash build.sh --locked
# A browser can't make an answer with a status outside 200-599 itself (some sites send 999): it is made
# with 200, and the real one is put on it afterwards.
grep -q 'const ret = new Response(getObject(arg0), getObject(arg1));' pkg/epoxy.js
sed -i 's/const ret = new Response(getObject(arg0), getObject(arg1));/const init = getObject(arg1), status = init.status, odd = status < 200 || status > 599; if (odd) init.status = 200; const ret = new Response(getObject(arg0), init); if (odd) Object.defineProperty(ret, "status", { value: status });/' pkg/epoxy.js
mkdir -p "$here/out"
cp pkg/epoxy.js pkg/epoxy.wasm "$here/out/"
ls -l "$here/out"

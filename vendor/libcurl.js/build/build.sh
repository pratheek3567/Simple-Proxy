#!/bin/bash
# Builds SP's copy of libcurl.js with OpenSSL inside it (statically linked) instead of Mbed TLS.
# Runs on Ubuntu 24.04 with its emscripten package; see .github/workflows/build-curl.yml.
# Result: out/libcurl.js and out/libcurl.wasm (finish.js takes the one-file build apart).
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"
export OPENSSL_TAG="${OPENSSL_TAG:-openssl-3.5.10}"
export OPENSSL_CFLAGS="${OPENSSL_CFLAGS:--O2}"
LIBCURL_COMMIT="2b6cff872414dd248437a9a9fe5cf84d62ecd64c"   # libcurl.js 0.7.5

WORK="${WORK:-$HERE/work}"
rm -rf "$WORK"; mkdir -p "$WORK"; cd "$WORK"
git init -q libcurl.js && cd libcurl.js
git fetch -q --depth=1 https://github.com/ading2210/libcurl.js "$LIBCURL_COMMIT"
git checkout -q FETCH_HEAD
git submodule update -q --init --depth=1 client/wisp_client
cd client

# OpenSSL instead of Mbed TLS
cp "$HERE/certs.c" libcurl/certs.c
cp "$HERE/openssl.sh" tools/openssl.sh; chmod +x tools/openssl.sh
python3 - <<'PY'
def swap(path, pairs):
    s = open(path).read()
    for a, b in pairs:
        assert s.count(a) >= 1, (path, a)
        s = s.replace(a, b)
    open(path, 'w').write(s)
swap('build.sh', [('-lmbedtls -lmbedcrypto -lmbedx509', '-lssl -lcrypto')])
swap('tools/all_deps.sh', [('MBEDTLS_PREFIX=$(realpath build/mbedtls-wasm)', 'OPENSSL_PREFIX=$(realpath -m build/openssl-wasm)'),
                           ('$MBEDTLS_PREFIX', '$OPENSSL_PREFIX'), ('tools/mbedtls.sh', 'tools/openssl.sh')])
swap('tools/curl.sh', [('MBEDTLS_PREFIX=$(realpath build/mbedtls-wasm)', 'OPENSSL_PREFIX=$(realpath build/openssl-wasm)'),
                       ('--with-mbedtls=$MBEDTLS_PREFIX', '--with-openssl=$OPENSSL_PREFIX --without-ca-bundle --without-ca-path --disable-ntlm --disable-tls-srp --disable-openssl-auto-load-config')])
swap('libcurl/request.c', [('extern struct curl_blob cacert_blob;', 'CURLcode use_ca_store(CURL* handle, void* ssl_ctx, void* arg);'),
                           ('curl_easy_setopt(http_handle, CURLOPT_CAINFO_BLOB, cacert_blob);', 'curl_easy_setopt(http_handle, CURLOPT_SSL_CTX_FUNCTION, &use_ca_store);')])
swap('javascript/copyright.js', [('- mbedtls: Apache License 2.0 (https://github.com/Mbed-TLS/mbedtls/blob/development/LICENSE)',
                                  '- openssl: Apache License 2.0 (https://github.com/openssl/openssl/blob/master/LICENSE.txt)')])
PY

./build.sh release single_file
rm -rf "$HERE/out"; mkdir -p "$HERE/out"
node "$HERE/finish.js" out/libcurl_full.js "$HERE/out"
ls -la "$HERE/out"

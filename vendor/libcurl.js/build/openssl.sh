#!/bin/bash
# Builds OpenSSL as static libraries for use with emscripten (in place of tools/mbedtls.sh).
set -x
set -e

CORE_COUNT=$(nproc --all)
PREFIX=$(realpath -m build/openssl-wasm)

cd build
rm -rf openssl
git clone -b "$OPENSSL_TAG" --depth=1 https://github.com/openssl/openssl
cd openssl

# Random numbers come from the browser's crypto.getRandomValues, which emscripten offers as getentropy().
python3 - <<'PY'
p = 'providers/implementations/rands/seeding/rand_unix.c'
s = open(p).read()
import re
m = re.search(r'static ssize_t syscall_random\(void \*buf, size_t buflen\)\s*\{\n', s)
assert m, 'syscall_random not found'
s = s[:m.start()] + '#include <unistd.h>\n' + m.group(0) + \
    '#ifdef __EMSCRIPTEN__\n    if (buflen > 256) buflen = 256;\n    return getentropy(buf, buflen) == 0 ? (ssize_t)buflen : -1;\n#endif\n' + s[m.end():]
open(p, 'w').write(s)
PY

emconfigure ./Configure linux-generic32 --prefix="$PREFIX" --libdir=lib --with-rand-seed=getrandom \
  no-asm no-threads no-shared no-dso no-module no-engine no-tests no-apps no-docs no-ui-console \
  no-async no-autoload-config no-secure-memory no-ktls no-egd no-legacy no-dtls no-quic no-srp no-srtp \
  no-sctp no-comp no-cms no-cmp no-ts no-ct no-nextprotoneg no-ssl-trace no-weak-ssl-ciphers \
  no-aria no-bf no-camellia no-cast no-idea no-md4 no-mdc2 no-rc2 no-rc4 no-rc5 no-rmd160 no-seed \
  no-sm2 no-sm3 no-sm4 no-whirlpool no-siv no-scrypt no-argon2 no-blake2 no-gost \
  no-ml-dsa no-slh-dsa enable-ec_nistp_64_gcc_128 \
  $OPENSSL_CFLAGS
# emconfigure leaves its folder in CROSS_COMPILE, which make would then put in front of "emcc" again
sed -i 's|^CROSS_COMPILE.*$|CROSS_COMPILE=|g' Makefile

emmake make -j"$CORE_COUNT" build_generated > /dev/null
emmake make -j"$CORE_COUNT" libssl.a libcrypto.a > ../openssl.log 2>&1 || { tail -60 ../openssl.log; exit 1; }

rm -rf "$PREFIX"
mkdir -p "$PREFIX/include" "$PREFIX/lib"
cp -r include/openssl "$PREFIX/include"
cp libssl.a libcrypto.a "$PREFIX/lib"

cd ../../

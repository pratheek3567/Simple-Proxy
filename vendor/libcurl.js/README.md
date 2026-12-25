# libcurl.js 0.7.5 with OpenSSL

[libcurl.js](https://github.com/ading2210/libcurl.js) is curl compiled to WebAssembly, so a web page can
make its own connections. The published version uses Mbed TLS. This one is built from the same source with
**OpenSSL 3.5.10 linked in statically**: everything is inside the two files here.

- `libcurl.js`: the program, with a few small changes marked "Patched:" (see `build/finish.js`)
- `libcurl.wasm`: curl, OpenSSL, nghttp2, zlib and Brotli
- `build/`: how they are made. `.github/workflows/build-curl.yml` runs it on GitHub's machines (Actions,
  "Build curl with OpenSSL", Run workflow) and puts the two files on the branch `build-curl-out`; copy them
  here and run `npm run build`.

Licenses: libcurl.js is under the GNU LGPL v3 or later (see `LICENSE`), curl under the curl license, OpenSSL
under the Apache License 2.0.

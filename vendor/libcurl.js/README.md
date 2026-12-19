# libcurl.js 0.7.5 (vendored)

`libcurl_full.js` is the single-file build of [libcurl.js](https://github.com/ading2210/libcurl.js) 0.7.5
(curl compiled to WebAssembly, with the WebAssembly embedded), downloaded from
https://cdn.jsdelivr.net/npm/libcurl.js@0.7.5/libcurl_full.js

One change was made (marked "Patched:" in `create_response` and `request_async`): response header values the
browser cannot hold, such as curly quotes sent as raw bytes, are tidied, and an error while building the response
fails the request instead of leaving it hanging forever.

It is licensed under the GNU LGPL v3 or later (see `LICENSE`). Source code: https://github.com/ading2210/libcurl.js

`npm run build` copies it into `index.html`. To use a different version, replace `libcurl_full.js` and rebuild.

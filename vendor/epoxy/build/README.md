# Epoxy, with connections that really close

`epoxy.patch` is for https://github.com/MercuryWorkshop/epoxy-tls (AGPL-3.0) at commit
9cde724aea1a0f5e46b1c962b3d19ca1389af074 (version 2.1.20-1).

What it changes:
- Closing a connection sends the close message. Before, it was queued and never sent, so a
  stopped download went on through the relay.
- A connection that is dropped, or that nobody waits for anymore, is closed too.
- `fetch` takes `stop`, a promise that ends the request.
- At most 8 idle connections are kept for each site.
- Answers with a status outside 200-599 (some sites send 999) come through (a line in `build.sh`).

`../epoxy.js` and `../epoxy.wasm` are the result, built on GitHub's machines by
`.github/workflows/build-epoxy.yml` (Actions, "Build Epoxy", Run workflow; about 3 minutes). It puts
the two files on the branch `build-epoxy-out`; copy them here and run `npm run build`.

`build.sh` does the work and also runs on any Linux computer. The tools it downloads have fixed
versions and are checked against their checksums: Rust nightly-2026-10-22, wasm-bindgen 0.2.100,
binaryen 133.

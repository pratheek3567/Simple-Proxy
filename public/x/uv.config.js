/* Ultraviolet settings for Simple Proxy's experimental engine (served at /x/). */
self.__uv$config = {
  prefix: '/x/uv/service/',
  encodeUrl: Ultraviolet.codec.xor.encode,
  decodeUrl: Ultraviolet.codec.xor.decode,
  handler: '/x/uv/uv.handler.js',
  client: '/x/uv/uv.client.js',
  bundle: '/x/uv/uv.bundle.js',
  config: '/x/uv.config.js',
  sw: '/x/uv/uv.sw.js',
};

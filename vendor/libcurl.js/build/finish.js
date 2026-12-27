// Last step of build.sh: takes libcurl.js's one-file build apart into libcurl.js and libcurl.wasm
// and makes SP's small changes (each marked "Patched:"). Usage: node finish.js libcurl_full.js outFolder
'use strict';
const fs = require('fs'), path = require('path');
const [, , from, to] = process.argv;
let s = fs.readFileSync(from, 'utf8');
function swap(a, b) {
  if (s.split(a).length !== 2) throw new Error('expected once: ' + a.slice(0, 80));
  s = s.split(a).join(b);
}
const m = /data:application\/octet-stream;base64,([A-Za-z0-9+/=]+)/.exec(s);
const wasm = Buffer.from(m[1], 'base64');
s = s.replace(m[0], '');

// 1. load_wasm() takes the bytes too, so the WebAssembly can be kept packed until it's needed.
swap('  if (!wasmBinaryFile || !isDataURI(wasmBinaryFile)) {\n    wasmBinaryFile = url;',
     '  if (!wasmBinaryFile || !isDataURI(wasmBinaryFile)) {\n    //Patched: the WebAssembly itself (a Uint8Array) works here, not only its address.\n' +
     '    if (typeof url !== "string") { wasmBinary = url; url = "libcurl.wasm"; }\n    wasmBinaryFile = url;');
// 2. A response header the browser can't hold no longer hangs the request.
swap('        let response_json = c_func_str(_http_get_info, [http_handle]);\n        let response = this.constructor.create_response(stream, JSON.parse(response_json));\n',
     '        let response;\n        try {\n          let response_json = c_func_str(_http_get_info, [http_handle]);\n' +
     '          response = this.constructor.create_response(stream, JSON.parse(response_json));\n        }\n        catch (e) { reject(e); return; }\n');
swap('  static create_response(response_data, response_info) {\n',
     '  static create_response(response_data, response_info) {\n' +
     '    //Patched: a header value the browser can\'t hold (bytes past Latin-1, line breaks) would throw\n' +
     '    //below and leave the request hanging forever, so tidy such values first.\n' +
     '    response_info.headers = (response_info.headers || []).filter(h => /^[!#$%&\'*+.^_`|~0-9A-Za-z-]+$/.test(h[0])).map(h => [h[0], String(h[1]).replace(/[\\r\\n\\0]/g, " ").replace(/[^\\x00-\\xff]/g, "?")]);\n');
// 3. WebSockets: a refused one is reported (it stayed silent), and messages don't queue up.
swap('      else {\n        this.cleanup(error);\n      }\n    };\n    let request_options = {\n      headers: this.options.headers || {}\n    };\n    if (this.protocols) {',
     '      else {\n        //Patched: a refused connection is reported too (cleanup() only tells about open ones).\n        this.connected = true;\n        setTimeout(() => this.cleanup(error), 0);\n      }\n    };\n    let request_options = {\n      headers: this.options.headers || {}\n    };\n    if (this.protocols) {');
swap('        this.connected = true;\n        this.recv_loop = setInterval(() => {\n          let data = this.recv();\n          if (data !== null) this.onmessage(data);\n        }, 0);\n        this.onopen();\n      }\n      else {\n        //Patched: a refused',
     '        this.connected = true;\n        this.recv_loop = setInterval(() => {\n          //Patched: all the messages that have arrived, not one each time.\n          for (let i = 0; i < 200 && this.connected; i++) {\n            let data = this.recv();\n            if (data === null) break;\n            this.onmessage(data);\n          }\n        }, 0);\n        this.onopen();\n      }\n      else {\n        //Patched: a refused');
// 4. Requests and sockets were polled 250 times a second for as long as one was open. One scheduler
//    does it now: at once when the relay brought something or while bytes are moving, and otherwise
//    after 1, 2, 4 ... 100 ms.
swap('class CurlSession {\n',
     '//Patched: everything that has to be polled, in one place (see build/finish.js).\n' +
     'const polls = new Set(), poll_channel = new MessageChannel();\n' +
     'let poll_gap = 0, poll_timer = null, poll_soon = false, bytes_moved = false;\n' +
     'function run_polls() {\n  poll_soon = bytes_moved = false;\n  clearTimeout(poll_timer);\n  poll_timer = null;\n' +
     '  for (let poll of [...polls]) {\n    try { if (polls.has(poll)) poll(); }\n    catch (e) { setTimeout(() => { throw e; }, 0); }\n  }\n' +
     '  if (!polls.size || poll_soon) return;\n  if (bytes_moved) return wake_polls();\n  poll_gap = poll_gap ? Math.min(poll_gap * 2, 100) : 1;\n  poll_timer = setTimeout(run_polls, poll_gap);\n}\n' +
     'poll_channel.port1.onmessage = run_polls;\n' +
     'function wake_polls() {\n  poll_gap = 0;\n  if (poll_soon || !polls.size) return;\n  poll_soon = true;\n  poll_channel.port2.postMessage(0);\n}\n' +
     'function add_poll(poll) {\n  polls.add(poll);\n  wake_polls();\n  return poll;\n}\n' +
     'function remove_poll(poll) {\n  polls.delete(poll);\n}\n\nclass CurlSession {\n');
swap('    this.event_loop = setInterval(() => {\n      this.event_loop_func();\n    }, 0);\n', '    this.event_loop = add_poll(() => this.event_loop_func());\n');
swap('    if (this.event_loop) {\n      return;\n    }\n', '    if (this.event_loop) {\n      wake_polls();\n      return;\n    }\n');
swap('  event_loop_func() {\n    let libcurl_active = _session_get_active(this.session_ptr);\n', '  event_loop_func() {\n    let libcurl_active = this.session_ptr && _session_get_active(this.session_ptr);\n    if (!this.session_ptr) this.active_requests = 0;\n');
swap('      clearInterval(this.event_loop);\n', '      remove_poll(this.event_loop);\n');
swap('        this.recv_loop = setInterval(() => {\n          //Patched', '        this.recv_loop = add_poll(() => {\n          //Patched');
swap('            this.onmessage(data);\n          }\n        }, 0);\n', '            this.onmessage(data);\n          }\n        });\n');
swap('        this.recv_loop = setInterval(() => {\n          let data = this.recv();\n          if (data != null) this.onmessage(data);\n        }, 0);\n', '        this.recv_loop = add_poll(() => {\n          let data = this.recv();\n          if (data != null) this.onmessage(data);\n        });\n');
swap('    if (this.recv_loop) \n      clearInterval(this.recv_loop);\n', '    if (this.recv_loop) \n      remove_poll(this.recv_loop);\n');
swap('    clearInterval(this.recv_loop);\n', '    remove_poll(this.recv_loop);\n');
swap('  wasm_ready = true;\n  _init_curl();\n', '  wasm_ready = true;\n  _init_curl();\n  for (let name of ["open", "message", "close", "error"]) Module.websocket.on(name, wake_polls);\n');
// 5. A session stays with the relay that was set when it was made, so several relays can be used at once.
swap('    this.session_ptr = _session_create();\n', '    this.session_ptr = _session_create();\n    this.relay = websocket_url;\n');
swap('  set_connections(connections_limit,', '  //Patched: every session through its own relay.\n  perform() {\n    Module.websocket.url = this.relay;\n    if (typeof SOCKFS.websocketArgs !== "undefined")\n      SOCKFS.websocketArgs.url = this.relay;\n    _session_perform(this.session_ptr);\n  }\n\n  set_connections(connections_limit,');
swap('    _session_add_request(this.session_ptr, request_ptr);\n    _session_perform(this.session_ptr);\n', '    _session_add_request(this.session_ptr, request_ptr);\n    this.perform();\n');
swap('    if (libcurl_active || this.active_requests) {\n      _session_perform(this.session_ptr);\n', '    if (libcurl_active || this.active_requests) {\n      this.perform();\n');
// 6. The app is told about each connection to a relay (libcurl.onsocket).
swap('    this.ws = new WebSocket(this.wisp_url);\n', '    this.ws = new WebSocket(this.wisp_url);\n    //Patched: the app can watch it.\n    if (api.onsocket) api.onsocket(this.ws);\n');
swap('  onload() {},\n  events: new EventTarget()\n', '  onload() {},\n  onsocket: null,\n  events: new EventTarget()\n');
swap('    delete _wisp_connections[this.real_url];\n', '    //Patched: only itself, not the connection that has taken its place meanwhile.\n    if (_wisp_connections[this.real_url] === this.connection) delete _wisp_connections[this.real_url];\n');
swap('var queued=sock.recv_queue.shift();if(!queued){', 'var queued=sock.recv_queue.shift();if(queued)bytes_moved=true;if(!queued){');
swap('try{dest.socket.send(data);return length}', 'try{dest.socket.send(data);bytes_moved=true;return length}');
//    An upload waits when the relay is slower than it, instead of piling up here.
swap('else if(dest.socket.readyState===dest.socket.CONNECTING){throw new FS.ErrnoError(6)}}if(ArrayBuffer', 'else if(dest.socket.readyState===dest.socket.CONNECTING||dest.socket.bufferedAmount>1048576){throw new FS.ErrnoError(6)}}if(ArrayBuffer');
swap('      this.send(this.send_buffer.shift());\n    }\n', '      this.send(this.send_buffer.shift());\n    }\n    wake_polls();\n');
swap('    _request_cleanup(request_ptr);\n', '    _request_cleanup(request_ptr);\n    wake_polls();\n');
// 7. The upload was also written into the request's JSON, a number for every byte (5 seconds for 4 MB).
swap('      let params_json = JSON.stringify(params);\n', '      let params_json = JSON.stringify({...params, body: undefined, signal: undefined});\n');
// 8. An answer that breaks off is an error for whoever reads it, not a short file.
swap('      try {\n        stream_controller.close();\n      }\n      catch {}\n      end_callback(error);\n',
     '      try {\n        if (error > 0 && headers_received) stream_controller.error(new TypeError(`The answer broke off with error code ${error}: ${get_error_str(error)}`));\n        else stream_controller.close();\n      }\n      catch {}\n      end_callback(error);\n');
// 9. "Not changed" (304) has no body, like 204 and 205; giving it one made the browser refuse the whole
//    answer. And a status browsers can't make themselves (999) no longer makes the request fail.
swap('    if (response_info.status === 204 || response_info.status === 205) {\n      response_data = null;\n', '    //Patched: 304 too.\n    if ([204, 205, 304].includes(response_info.status)) {\n      response_data = null;\n');
swap('    let response_obj = new Response(response_data, response_info);\n', '    //Patched: with 200 instead of a status outside 200-599; the real one is put in below.\n    let fits = response_info.status >= 200 && response_info.status <= 599;\n    let response_obj = new Response(response_data, fits ? response_info : {...response_info, status: 200});\n');
// 10. A WebSocket says which subprotocol the site picked, and what else it answered.
{ const at = s.indexOf("        this.connected = true;\n        this.recv_loop = add_poll(", s.indexOf("class CurlWebSocket")); if (at < 0) throw new Error("no WebSocket"); s = s.slice(0, at) + "        this.connected = true;\n        //Patched: what the site answered (the subprotocol it picked, its cookies).\n        try { this.answer = JSON.parse(c_func_str(_http_get_info, [this.http_handle])).headers || []; } catch { this.answer = []; }\n        this.recv_loop = add_poll(" + s.slice(at + 65); }
swap("    return this.protocols[0] || \"\";", "    //Patched: the one the site picked, not the first one asked for.\n    let picked = this.answer.find((x) => /^sec-websocket-protocol$/i.test(x[0]));\n    return picked ? picked[1] : \"\";\n  }\n  get answer() {\n    return (this.socket && this.socket.answer) || [];");
// 11. The plain connection (TLSSocket): without TLS too, reads all there is, and says whether it could send.
swap("    this.url = `https://${hostname}:${port}`;\n    this.options = options;\n", "    //Patched: without encryption too (options.plain).\n    this.url = `${options.plain ? \"http\" : \"https\"}://${hostname}:${port}`;\n    this.options = options;\n");
swap("          let data = this.recv();\n          if (data != null) this.onmessage(data);\n        });\n        this.onopen();\n      }\n      else {\n        this.cleanup(error);\n      }\n", "          //Patched: everything that has arrived, not one piece each time.\n          for (let i = 0; i < 200 && this.connected && this.recv(); i++);\n        });\n        this.onopen();\n      }\n      else {\n        //Patched: after curl is done with it, not in the middle of its own call.\n        setTimeout(() => this.cleanup(error), 0);\n      }\n");
swap("      this.onmessage(data)\n    }\n", "      this.onmessage(data)\n      _free(data_ptr);\n      _free(result_ptr);\n      return true;\n    }\n");
swap("    _send_to_socket(this.http_handle, data_ptr, data_len);\n    _free(data_ptr);\n", "    //Patched: says how it went (81: not now, send the same again).\n    let sent = _send_to_socket(this.http_handle, data_ptr, data_len);\n    _free(data_ptr);\n    wake_polls();\n    return sent;\n");
fs.mkdirSync(to, { recursive: true });
fs.writeFileSync(path.join(to, 'libcurl.js'), s);
fs.writeFileSync(path.join(to, 'libcurl.wasm'), wasm);
console.log('libcurl.js ' + s.length + ', libcurl.wasm ' + wasm.length);

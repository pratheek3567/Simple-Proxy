// Runs the Simple Proxy server on this computer and opens a free Cloudflare Quick Tunnel to it.
// The tunnel's address changes every start, so it is posted (signed with your password) to a
// notice board on ntfy.sh that only copies of Simple Proxy with your password know how to find.
// Start it with start.cmd. Stop it by closing the window.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const https = require('https');
const { spawn } = require('child_process');

const dir = __dirname;
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');

// The password file (made by set-password.cmd). Kept only on this computer.
const envFile = path.join(dir, '.env');
if (!fs.existsSync(envFile)) { console.log('No password set yet. Run set-password.cmd first.'); process.exit(1); }
for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m) process.env[m[1]] = JSON.parse(m[2]);
}
if (!process.env.PROXY_PASSWORD) { console.log('The password file has no PROXY_PASSWORD. Run set-password.cmd again.'); process.exit(1); }
process.env.PORT = process.env.PORT || '8080';
process.env.HOST = '127.0.0.1';                          // only the tunnel reaches it, not your home network
process.env.TRUST_PROXY = '1';
process.env.GAME_SITES = process.env.GAME_SITES || 'https://madalin-cars.vercel.app';

const key = sha('simple-proxy:' + process.env.PROXY_PASSWORD);   // the same key the app sends
const topic = 'sp-' + sha('home-topic:' + key).slice(0, 32);       // only password holders can work this out

// server.js next to this file (a copied folder), or one folder up (the repository's home-server folder).
require(fs.existsSync(path.join(dir, 'server.js')) ? path.join(dir, 'server.js') : path.join(dir, '..', 'server.js'));

function post(url) {
  const sig = crypto.createHmac('sha256', key).update(url).digest('hex');
  const req = https.request({ host: 'ntfy.sh', path: '/' + topic, method: 'POST', headers: { 'Content-Type': 'text/plain' } }, (res) => {
    res.resume();
    console.log(res.statusCode === 200 ? 'Posted the address for Simple Proxy.' : 'Could not post the address (' + res.statusCode + ').');
  });
  req.on('error', (e) => console.log('Could not post the address: ' + e.message));
  req.end(url + ' ' + sig);
}

// Antivirus that re-signs secure connections (Norton's Web Shield, for example) breaks Private mode:
// pages fail with "error 60". Then the address isn't posted, so Simple Proxy keeps using your other servers.
function connectionsClean() {
  return new Promise((resolve) => {
    // Only the public certificate list (like Simple Proxy uses), not Windows' list, where antivirus adds itself.
    const tls = require('tls');
    const s = tls.connect(443, 'www.wikipedia.org', { servername: 'www.wikipedia.org', ca: tls.rootCertificates }, () => { s.end(); resolve(true); });
    s.on('error', () => resolve(false));
    s.setTimeout(15000, () => { s.destroy(); resolve(true); });   // no internet: not this problem
  });
}

let address = null, again = null;
async function tunnel() {
  if (!(await connectionsClean())) {
    console.log('\nSomething on this computer (probably Norton\'s Web Shield) is re-signing secure connections,');
    console.log('so pages would fail in Private mode. Exclude node.exe from that scanning, then start this again.');
    console.log('Nothing was posted, so Simple Proxy keeps using your other servers.\n');
    return;
  }
  const cf = spawn(path.join(dir, 'cloudflared.exe'), ['tunnel', '--no-autoupdate', '--url', 'http://127.0.0.1:' + process.env.PORT], { windowsHide: true });
  const look = (b) => {
    const m = String(b).match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);
    if (m && m[0] !== address) {
      address = m[0];
      console.log('\nYour home server is at ' + address + '\nKeep this window open while you use Simple Proxy.\n');
      post(address);
      clearInterval(again);
      again = setInterval(() => post(address), 6 * 60 * 60 * 1000);   // notices expire after 12 hours
    }
  };
  cf.stdout.on('data', look); cf.stderr.on('data', look);
  cf.on('exit', (code) => { console.log('The tunnel stopped (' + code + '). Starting it again in 10 seconds…'); address = null; setTimeout(tunnel, 10000); });
}
tunnel();

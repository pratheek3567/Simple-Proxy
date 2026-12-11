#!/usr/bin/env node
// Sets the password the app itself checks, so it asks for it even when no server
// answers (public relays). Use the same password as PROXY_PASSWORD on your server.
// Writes password-check.json: a slow, salted fingerprint of the password, not the
// password. Then run `npm run build`.
// Usage: node tools/set-password.js
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROUNDS = 60000;
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');

function ask(question) {
  return new Promise((resolve) => {
    const stdin = process.stdin;
    process.stdout.write(question);
    let text = '';
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    const onData = (ch) => {
      if (ch === '\r' || ch === '\n' || ch === '\u0004') {
        stdin.setRawMode(false); stdin.pause(); stdin.removeListener('data', onData);
        process.stdout.write('\n');
        resolve(text);
      } else if (ch === '\u0003') {
        process.stdout.write('\n'); process.exit(1);
      } else if (ch === '\u007f' || ch === '\b') {
        text = text.slice(0, -1);
      } else {
        text += ch;
      }
    };
    stdin.on('data', onData);
  });
}

(async () => {
  if (!process.stdin.isTTY) { console.error('Run this in a terminal, so the password can be typed without showing it.'); process.exit(1); }
  const pw = await ask('Password (the same as on your server, not shown): ');
  if (!pw) { console.error('No password typed. Nothing changed.'); process.exit(1); }
  const again = await ask('Type it again: ');
  if (pw !== again) { console.error("The two don't match. Nothing changed."); process.exit(1); }
  const key = sha('simple-proxy:' + pw);       // what the app sends to the server
  const salt = crypto.randomBytes(16).toString('hex');
  let h = key;
  for (let i = 0; i < ROUNDS; i++) h = sha(salt + h);
  const file = path.join(__dirname, '..', 'password-check.json');
  fs.writeFileSync(file, JSON.stringify({ salt, rounds: ROUNDS, hash: h }) + '\n');
  console.log('Saved password-check.json. Now run: npm run build');
})();

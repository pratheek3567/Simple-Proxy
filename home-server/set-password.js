// Saves the passwords for the home server in .env (this computer only). Not shown while typing.
'use strict';
const fs = require('fs');
const path = require('path');

function ask(q) {
  return new Promise((resolve) => {
    const s = process.stdin; let t = '';
    process.stdout.write(q); s.setRawMode(true); s.resume(); s.setEncoding('utf8');
    const on = (c) => {
      if (c === '\r' || c === '\n') { s.setRawMode(false); s.pause(); s.removeListener('data', on); process.stdout.write('\n'); resolve(t); }
      else if (c === '\u0003') process.exit(1);
      else if (c === '\u007f' || c === '\b') t = t.slice(0, -1);
      else t += c;
    };
    s.on('data', on);
  });
}
(async () => {
  const pw = await ask('Simple Proxy password (same as on Render and Fly, not shown): ');
  if (!pw || pw !== await ask('Type it again: ')) { console.log("Empty, or the two don't match. Nothing saved."); process.exit(1); }
  const admin = await ask('Admin password (Enter to leave the admin page off): ');
  let out = 'PROXY_PASSWORD=' + JSON.stringify(pw) + '\n';
  if (admin) out += 'ADMIN_PASSWORD=' + JSON.stringify(admin) + '\n';
  fs.writeFileSync(path.join(__dirname, '.env'), out);
  console.log('Saved. Now run start.cmd.');
})();

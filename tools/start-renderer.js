// Starts the page renderer on this computer. The first time it also installs what's needed, into build/renderer.
// Double-click start-renderer.bat (Windows), or run start-renderer.sh (Mac, Linux).
'use strict';
const { spawn, spawnSync } = require('child_process');
const crypto = require('crypto'), fs = require('fs'), net = require('net'), path = require('path');

const ROOT = path.join(__dirname, '..'), HOME = path.join(ROOT, 'build', 'renderer'), WIN = process.platform === 'win32';
const PORT = Number(process.env.RENDER_PORT) || 8770, SERVER = PORT + 1;
const VENV = path.join(HOME, 'venv'), PY = path.join(VENV, WIN ? 'Scripts/python.exe' : 'bin/python');
const NEEDS = path.join(ROOT, 'renderer', 'requirements.txt'), DONE = path.join(HOME, 'installed.txt'), KEY_FILE = path.join(HOME, 'key.txt');
const running = [];
let closing = false;

function close(code, why) {
  if (closing) return;
  closing = true;
  if (why) console.log('\n' + why);
  for (const p of running) {
    if (p.exitCode !== null || !p.pid) continue;
    // (Python's starter has the real one as its child: the whole tree has to go.)
    if (WIN) spawnSync('taskkill', ['/pid', String(p.pid), '/T', '/F'], { stdio: 'ignore' }); else p.kill();
  }
  process.exit(code);
}
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) process.on(s, () => close(0));

const read = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch (e) { return ''; } };
const run = (cmd, args, more) => spawnSync(cmd, args, { cwd: ROOT, stdio: 'inherit', ...more }).status === 0;
const answers = (port) => new Promise((done) => {
  const s = net.connect(port, '127.0.0.1');
  s.setTimeout(1500, () => { s.destroy(); done(false); });
  s.on('connect', () => { s.destroy(); done(true); }).on('error', () => done(false));
});

function findPython() {
  for (const [cmd, ...args] of WIN ? [['py', '-3'], ['python'], ['python3']] : [['python3'], ['python']]) {
    const r = spawnSync(cmd, [...args, '-c', 'import sys; print(sys.version_info >= (3, 10))'], { encoding: 'utf8' });
    if (r.status === 0 && /True/.test(r.stdout)) return [cmd, ...args];
  }
  return null;
}
// The browser that is here already: Chrome, or else Edge (every Windows has it).
function findBrowser() {
  const at = WIN ? [process.env.LOCALAPPDATA, process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)']].filter(Boolean) : [''];
  const where = WIN ? { chrome: 'Google/Chrome/Application/chrome.exe', msedge: 'Microsoft/Edge/Application/msedge.exe' }
    : process.platform === 'darwin' ? { chrome: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', msedge: '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge' }
      : { chrome: '/opt/google/chrome/chrome', msedge: '/opt/microsoft/msedge/msedge' };
  return Object.keys(where).find((k) => at.some((d) => fs.existsSync(path.join(d, where[k])))) || '';
}

function install(channel) {
  const wanted = read(NEEDS) + (channel ? '' : 'its own browser\n');
  if (read(DONE) === wanted && spawnSync(PY, ['-c', 'import aiohttp, playwright'], { stdio: 'ignore' }).status === 0) return;
  const python = findPython();
  if (!python) close(1, 'Python 3.10 or newer is needed: https://www.python.org/downloads/\nInstall it, then start this again.');
  console.log('First start: installing what the renderer needs. This takes a minute or two.');
  fs.rmSync(VENV, { recursive: true, force: true });
  if (!run(python[0], [...python.slice(1), '-m', 'venv', VENV])) close(1, 'Python could not make its folder. See the message above.');
  const pip = ['-m', 'pip', 'install', '--quiet', '--disable-pip-version-check', '--no-cache-dir', '-r', NEEDS];
  // (An older pip doesn't know the certificates of an antivirus program unless it's told to look.)
  if (!run(PY, pip) && !run(PY, [...pip, '--use-feature=truststore'])) close(1, 'The install did not finish. Check the internet connection and start this again.');
  if (!channel && !run(PY, ['-m', 'playwright', 'install', 'chromium'], { env: browserEnv() })) close(1, 'The browser could not be downloaded. Start this again, or install Chrome.');
  fs.writeFileSync(DONE, wanted);
}
const browserEnv = () => ({ ...process.env, PLAYWRIGHT_BROWSERS_PATH: path.join(HOME, 'browser') });

// Starts one part and waits until it answers.
async function start(name, cmd, args, env, port) {
  const p = spawn(cmd, args, { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let said = '';
  const keep = (d) => { said = (said + d).slice(-2000); };
  p.stdout.on('data', keep); p.stderr.on('data', keep);
  running.push(p);
  p.on('error', (e) => close(1, name + ' could not start: ' + e.message));
  p.on('close', () => close(1, name + ' stopped.\n' + said.trim()));
  for (let i = 0; i < 120 && !closing; i++) {
    if (await answers(port)) return;
    await new Promise((r) => setTimeout(r, 250));
  }
  close(1, name + ' did not answer.\n' + said.trim());
}

(async () => {
  for (const p of [PORT, SERVER]) {
    if (await answers(p)) close(1, 'Port ' + p + ' is in use already. The renderer is probably open in another window.');
  }
  fs.mkdirSync(HOME, { recursive: true });
  const channel = findBrowser();
  install(channel);
  if (!fs.existsSync(path.join(ROOT, 'node_modules', 'ws')) &&
      !run('npm install --omit=dev --no-audit --no-fund --loglevel=error', [], { shell: true })) close(1, 'npm install did not finish. See the message above.');

  let key = read(KEY_FILE).trim();
  if (key.length < 16) { key = crypto.randomBytes(24).toString('hex'); fs.writeFileSync(KEY_FILE, key + '\n', { mode: 0o600 }); }
  const password = crypto.randomBytes(24).toString('hex');       // only between the two parts, new at each start

  console.log('Starting...');
  await start('The server', process.execPath, ['server.js'],
    { ...process.env, HOST: '127.0.0.1', PORT: String(SERVER), PROXY_PASSWORD: password, ADMIN_PASSWORD: password + 'a', KEEP_AWAKE: 'off' }, SERVER);
  await start('The renderer', PY, [path.join('renderer', 'renderer.py')], {
    ...browserEnv(), PYTHONUNBUFFERED: '1', RENDER_HOST: '127.0.0.1', RENDER_PORT: String(PORT), RENDER_KEY: key, RENDER_CHANNEL: channel,
    RENDER_PROXY: 'http://127.0.0.1:' + SERVER, RENDER_PROXY_PASSWORD: password,
  }, PORT);
  console.log(`
The page renderer is on. Keep this window open while you use it.

In Simple Proxy: Settings, Technical, Page renderer (only needed once):

  Address:  http://localhost:${PORT}/sp-render
  Key:      ${key}

Then, on a site that doesn't load right: Tools, Fix this site.
Google sign-in and Gmail open in it by themselves. Alt+. opens any other page in it.
To stop the renderer, close this window.`);
})();

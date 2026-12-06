# Simple Proxy

A small proxy server with one optional dependency. Run it on any computer that has Node.js, or deploy it and use it from a URL.

It does two things on the same port:

- **Web proxy:** open the page, type an address, and browse that site through the proxy.
- **Forward proxy:** point a computer's or browser's HTTP/HTTPS proxy setting at it, and all of that computer's web traffic goes through it.

## Open it from a file (index.html)

[`index.html`](index.html) is a launcher you can keep on your computer and open by double-clicking.

1. On GitHub, open `index.html` and click the **Download raw file** button (the down arrow at the top right of the file).
2. Save it anywhere, for example on your Desktop.
3. Double-click it. Type a site or a search and click **Go**.

Sites open **inside the file**, below a small toolbar with Home, Back, Forward, Reload and an address bar, so your browser tab stays on `index.html`. The **↗** button opens the current page in a normal browser tab. If you'd rather always use a normal tab, tick **Open sites in a normal browser tab instead** on the home screen.

The launcher sends your browsing through your proxy server. It's set to the Render server by default, and you can pick another with **Change server**, for example `http://localhost:8080` if you're running the server yourself. The first time, the server asks for your password inside the page. After that, the browser remembers you for 30 days. Logging in through the file and logging in at the link are remembered separately.

A page opened from a file can't load other websites on its own, because browsers block that for security. That's why the launcher still needs the server to be running somewhere. The dot at the bottom shows green when the server is reachable, and yellow while a sleeping free Render server wakes up.

A few sites refuse to work inside a frame, for example some sign-in pages. Use the **↗** button for those.

## Experimental: libcurl.html (curl in your browser)

[`libcurl.html`](libcurl.html) is a second launcher you can download and double-click. Instead of the server loading pages for you, it runs **curl inside the page**, using [libcurl.js](https://github.com/ading2210/libcurl.js) (curl compiled to WebAssembly).

- **Encrypted in your browser.** curl does the HTTPS encryption itself, so the server only relays encrypted data over a WebSocket (the "Wisp" relay at `/wisp/`) and can't read the pages.
- **No service worker and no page scripts.** Each page is fetched with curl and rebuilt without its JavaScript. Styles, images, links, forms and cookies all go through curl. Articles, Wikipedia, docs, Hacker News and DuckDuckGo Lite work well. Sites that need JavaScript, like YouTube or web apps, don't.
- **Setup:** the first time, enter the server address and your password. curl itself (about 1.5 MB) loads from the jsDelivr CDN.

The relay needs the server's one dependency, so run `npm install` once if you start the server yourself. `start.bat`/`start.sh` and Render do this automatically.

**If you run the server on your own computer:** some antivirus programs, such as Norton, scan HTTPS by intercepting it with their own certificate. curl in the page doesn't trust that certificate, so every HTTPS site fails with "error code 60". Use the Render server instead, or turn off that antivirus feature.

## Run it on your computer

1. Install [Node.js](https://nodejs.org) 18 or newer.
2. Download this project (on GitHub: **Code → Download ZIP**) and unzip it.
3. Start it:
   - **Windows:** double-click `start.bat`
   - **macOS / Linux:** run `./start.sh`
   - **Any system:** run `npm start` in this folder
4. Open http://localhost:8080

### Use it for your whole computer

While it is running, set the system proxy (or a browser's proxy) to:

| Setting | Value |
|---|---|
| HTTP proxy | `localhost`, port `8080` |
| HTTPS / secure proxy | `localhost`, port `8080` |

- **Windows:** Settings → Network & internet → Proxy → Manual proxy setup
- **macOS:** System Settings → Network → (your network) → Details → Proxies
- **Firefox:** Settings → Network Settings → Manual proxy configuration (tick "Also use this proxy for HTTPS")

To let other devices on your network use it, give them this computer's local IP address instead of `localhost`. Set a password first (see below).

## Settings

Set these as environment variables.

| Variable | Default | What it does |
|---|---|---|
| `PORT` | `8080` | The port to listen on. Hosting sites set this for you. |
| `HOST` | `0.0.0.0` | The address to listen on. Use `127.0.0.1` to allow only this computer. |
| `PROXY_PASSWORD` | *(none)* | Requires a password. The web page shows a login screen. For forward proxy use, enter any user name with this password. **Set this before you put the proxy online.** |
| `ALLOW_PRIVATE` | `false` | Allows `localhost` and private network addresses such as `192.168.x.x`. These are blocked by default so a public proxy can't be used to reach the server's own network. |

Examples:

```sh
# macOS / Linux
PROXY_PASSWORD=change-me PORT=3000 node server.js
```

```powershell
# Windows PowerShell
$env:PROXY_PASSWORD = "change-me"; node server.js
```

## Put it on GitHub

```sh
git init
git add .
git commit -m "Simple Proxy"
git branch -M main
git remote add origin https://github.com/YOUR-NAME/simple-proxy.git
git push -u origin main
```

Create the empty `simple-proxy` repository on github.com first. Don't add a README there, because this project already has one.

## Deploy it to a URL

Any host that runs Node.js or Docker works. You need a host that runs a server. GitHub Pages, and static or serverless hosts like Netlify and Vercel, won't work.

**Render** (free tier available)
1. Push this project to GitHub.
2. On render.com: **New → Blueprint**, and pick your repository. Render reads `render.yaml`.
3. Enter a `PROXY_PASSWORD` when it asks.
4. Your proxy will be at `https://simple-proxy-xxxx.onrender.com`.

**Railway, Fly.io, Koyeb, a VPS, or any Docker host**
- With Node.js, the start command is `node server.js`. There is no build step.
- With Docker, run `docker build -t simple-proxy .` and then `docker run -p 8080:8080 -e PROXY_PASSWORD=change-me simple-proxy`.

**Notes about hosted versions**
- Read your host's terms first. Some free hosting plans don't allow proxy services.
- Most hosts only pass normal web traffic, so on a hosted copy only the **web proxy** works. To use the whole-computer forward proxy, run it yourself, on your own computer or on a VPS with an open port.
- Always set `PROXY_PASSWORD` on a public deployment. Otherwise anyone who finds the URL can use your server.

## What works and what doesn't

The web proxy rewrites links, images, stylesheets, forms and JavaScript requests so that they stay inside the proxy. It works well for most news sites, articles, documentation, wikis and search results.

Very complex web apps may not work fully, including sites with Google or Microsoft logins, YouTube, and streaming or video-call sites. They use techniques that simple link rewriting can't handle, such as service workers, WebSockets and strict security checks. The forward proxy mode has none of these limits, because it passes traffic through without changing it.

## Use it responsibly

Follow the rules of the network you are on (school, work, public Wi-Fi) and the terms of the sites you visit. A proxy hides your browsing from the network, but the proxy's host can still see which sites you visit.

## License

MIT

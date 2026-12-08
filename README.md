# Simple Proxy

A small proxy server for Node.js. Run it on any computer that has Node.js, or deploy it and use it from a URL.

It does two things on the same port:

- **Web proxy:** open the page, type an address, and browse that site through the proxy.
- **Forward proxy:** point a computer's or browser's HTTP/HTTPS proxy setting at it, and all of that computer's web traffic goes through it.

## Open it from a file (index.html)

[`index.html`](index.html) is **one self-contained file** (about 2 MB). Put it anywhere — a USB drive, your Desktop, GitHub Pages — and open it. It loads nothing from a CDN or a fixed web address: curl ([libcurl.js](https://github.com/ading2210/libcurl.js), compiled to WebAssembly) is built into the file.

1. On GitHub, open `index.html` and click the **Download raw file** button (the down arrow at the top right of the file).
2. Save it anywhere and double-click it.
3. The first time, enter your server's address (already filled in) and password, then click **Connect**. The file checks the password, then asks whether to save it. If you save it, the file connects straight away next time. If not, it asks for the password each time you open it. Only a key made from the password is kept, in your browser, not the password itself. **Change server** forgets it.
4. Type a site, or just ask something ("how tall is mount everest"), and press Enter.

Sites always open **inside the file**, below a toolbar with Home, Back, Forward, Reload and an address bar. Your tab never goes to the site itself.

What the file has:

- **Tabs.** Click **+** for a new tab, **×** to close one. Middle-click or Ctrl+click a link in Private mode to open it in a background tab.
- **Bookmarks and history.** Click **☆** in the toolbar to bookmark a page. Bookmarks and your last 100 pages are listed on the home screen, with a **Clear history** button. They're stored in this browser only, never on the server.
- **Search like a browser.** Anything that isn't a web address is searched, the way a browser's address bar does it (`node.js` and `3.14` are searched; `github.com/x` is opened). While you type, the address bar and the home screen's box suggest searches from DuckDuckGo and matching bookmarks and history; use ↑ / ↓ and Enter, or click one. Pick the search engine on the home screen: DuckDuckGo (default), DuckDuckGo Lite, Brave Search, Startpage, Bing, Google or Yahoo. If a search engine answers with a robot check instead of results (Google and Brave often do this to relay addresses, and DuckDuckGo sometimes does for a few minutes), the search moves on by itself: DuckDuckGo, then Bing, Yahoo, Startpage, Brave Search and DuckDuckGo Lite.
- **VPN.** Click **VPN** in the toolbar or on the home screen, or press **Alt+V** to turn it on or off at once (pages open in Private mode load again through the new route). Your own IP is never shown to sites anyway: they see the relay's address. With the VPN on, Private mode's traffic goes file → relay → VPN → site, so sites see the VPN's address and the relay sees only encrypted data going to the VPN. Choose how it connects:
  - **My VPN (SOCKS5)**, the default: the SOCKS5 server from your VPN's website (Mullvad, NordVPN, Private Internet Access, Surfshark and others offer one), as `host:port`, with its username and password if it has them. `socks5://`, `socks4a://` and `http://` addresses work too. Site names are looked up by the VPN as well.
  - **Free public proxies**: the file picks a working free SOCKS5 proxy from public lists and changes to another when one stops working. Free, but slow (finding one can take a minute) and run by strangers. They can't read your pages, since HTTPS is encrypted in the file, but they can see which sites you visit.

  If the VPN is on but not working (wrong address or password), pages don't load and say why. Nothing is sent without it. **What sites see** shows the address sites see right now. **Switch between public relays** spreads your traffic over several public relays and moves to the next one when one fails, and **New route** changes the relay (and the free proxy) at once. The VPN works in Private mode. Full mode pages are loaded by the server, without it. The VPN's login is kept in this browser only.
- **Keyboard shortcuts**, which also work while a site has focus:

  | Keys | Does |
  |---|---|
  | Alt+L or Ctrl+L | Go to the address bar |
  | Alt+← / Alt+→ | Back / forward |
  | Alt+T / Alt+W | New tab / close tab |
  | Alt+V | VPN on / off |
  | Alt+F | Full screen: hides the tabs and toolbar (press again, or Esc, to bring them back) |
  | Alt+B | Hide screen: a black screen, press again to come back. Click **hide screen** in the shortcuts line on the home screen to change the key (Alt+B, Alt+Q or Alt+Z) or make it go to a website of your choice instead |
  | Alt+I | Inspect: developer tools inside the page (elements, console, network, storage), press again to hide them |
  | Alt+1 … Alt+9 | Switch to tab 1 … 8, or the last tab |

- **Settings are remembered.** Mode, site scripts, search engine, VPN, relay switching, full screen and the hide-screen choice are kept in this browser and come back the next time you open the file.

- **Inspect tools.** Alt+I loads [Eruda](https://github.com/liriliri/eruda), a small set of developer tools that runs inside the page, through the proxy. It works in Private mode with site scripts on, and in Full mode. The browser's own developer tools (F12) see only the file, not the sites inside it.
- **A wake-up message.** A free Render server sleeps after 15 minutes without visitors and takes up to a minute to start. If the server is slow to answer, the file says it's waking up. Pages start loading right away either way, so it also works on computers where an extension or antivirus blocks that check.

There are two modes, picked on the home screen:

| Mode | How it works | Good for |
|---|---|---|
| **Private** (default) | curl inside the file fetches each page and does the HTTPS encryption itself. The server only relays encrypted data (the "Wisp" relay at `/wisp/`), so it can't read your pages. Pages run their own JavaScript (see below), and everything they load goes through curl: scripts, styles, pictures, fonts, `fetch`, WebSockets and cookies. No service worker. | Most sites, including ones built with JavaScript, like roblox.com |
| **Full** | The server loads and rewrites each page, and the file shows it in a frame. Scripts run, including WebSockets (live chat and updates). | Sites that need JavaScript |

**Site scripts in Private mode (beta):** each page runs in a sealed-off frame, so its scripts can't reach the app, your settings or other tabs. Before a script runs, the file rewrites it so that it sees the page's real address (`location`, `document.URL`, `history`), and a small helper in the frame hands every request to curl. Cookies stay in curl, as in a browser: scripts see the normal ones, but not `HttpOnly` ones. Turn **Run site scripts in Private mode** off on the home screen for a simpler, faster page without JavaScript.

Frames inside a page (embedded videos, maps, widgets, sign-in boxes) load the same way: each is sealed off on its own, loaded through curl, and can talk to the page around it with `postMessage` as it would on the real site. Web workers (background scripts, which Google Maps uses to draw the map) run too, with their requests going through curl. Browser games built with Unity WebGL, such as Madalin Stunt Cars on madalingames.com, work too. Their first load is big (Madalin Stunt Cars 2 is about 175 MB) and the loading bar only moves at the end, so give it a few minutes.

Things that don't work yet in Private mode: service workers, playing protected video (Netflix and similar), and plugins (`<object>`, `<embed>`, which show as a link). YouTube's site loads, but YouTube refuses to play videos to the addresses of public relays and hosting companies ("Sign in to confirm you're not a bot"), and Google Search does the same with a reCAPTCHA. That depends on the relay's address, not on the file: a relay run on a home connection (`node server.js` on your own computer) usually isn't blocked. Cloudflare's "Just a moment…" and "Verify you are human" checks sometimes pass and sometimes don't: besides running scripts, they look at the connection itself, and curl doesn't always look like a browser to them. Full mode may get further on those sites.

**Why it needs a relay:** web pages, including ones opened from a file, can't open internet connections by themselves, and browsers block reading other sites' pages. So the file always needs a relay that's online somewhere. It's set to the Render server by default; **Change server** points it at another one, such as `http://localhost:8080`. The file itself works offline — only the browsing needs the internet.

**Using it without your own server:** Private mode works with any [Wisp](https://github.com/MercuryWorkshop/wisp-protocol) relay, not just the one in your server. Your server is a Wisp relay too (at `/wisp/`). On the setup screen (**Change server**), fill in **Relay for Private mode**. Pick one of the public relays run by Mercury Workshop, the makers of Wisp and libcurl.js (`wss://wisp.mercurywork.shop/` or `wss://anura.pro/`), or type any other `wss://` address. Leave the server empty if you don't have one.

- A public relay can't read your pages: curl does the HTTPS encryption inside the file. It can see which sites you visit, and the content of plain `http://` pages.
- Full mode always needs your own server, so it's turned off when there isn't one.
- Public relays are run by other people and can go down or change. If one stops working, pick the other, or go back to your own server.

A few sites refuse to work inside a frame in Full mode, for example some sign-in pages.

**If you run the server on your own computer:** some antivirus programs, such as Norton, scan HTTPS by intercepting it with their own certificate. curl in Private mode doesn't trust that certificate, so every HTTPS site fails with "error code 60". Use the Render server, Full mode, or turn off that antivirus feature.

### Host it anywhere static files work

The app is plain files with no build step, no service worker and nothing to install, so any static host works. It also runs as a local file (`file://`).

| Where | How |
|---|---|
| **USB drive, Desktop, any folder** | Copy `index.html` there and double-click it. |
| **GitHub Pages** | In the repository's **Settings → Pages**, pick **Deploy from a branch**, branch `main`, folder `/ (root)`. The app is at `https://<user>.github.io/Simple-Proxy/`. (`.nojekyll` makes Pages serve the files as they are.) |
| **Vercel** | Import the repository. `vercel.json` tells Vercel to skip the install and build steps and serve the files as they are. Without it, Vercel would serve only the `public/` folder, which holds the server's own pages. |
| **Netlify** | Import the repository, or drag the folder onto Netlify Drop. `netlify.toml` serves the files as they are. |
| **Cloudflare Pages, Neocities, any web host** | Upload `index.html` (rename it if you like). On Cloudflare Pages, leave the build command empty and set the output folder to `/`. |
| **Google Sites** | **Insert → Embed → By URL** with the app's address on GitHub Pages, Vercel or Netlify. Or **Embed code** with the contents of [`dist/embed.html`](dist/embed.html), or, smaller, the one line from [`cdn.html`](cdn.html) that loads the app from jsDelivr. |
| **Google Docs** | A Doc can't run a web page. Put a link to the app's address on GitHub Pages, Vercel or Netlify in it. Or paste in the short `data:` link from [`dist/data-url-short.txt`](dist/data-url-short.txt) (1 KB) for people to copy into the address bar. The full `data:` link is too long for a Doc, which holds about a million characters. |
| **A note, chat or email** | The short `data:` link works anywhere text does. It downloads the app (from jsDelivr, or GitHub if jsDelivr is blocked), so it needs the internet. [`dist/data-url.txt`](dist/data-url.txt) carries the whole app and needs no download. |

### Renaming it or putting it inside another page

You can rename `index.html` to anything ending in `.html`. In Chrome and Edge your settings, bookmarks and history carry over; some other browsers treat a renamed file as new, so you'd connect again.

To show it inside another HTML file, put both files in the same folder and use a frame:

```html
<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>My page</title>
<style>html, body { margin: 0; height: 100%; } iframe { width: 100%; height: 100%; border: 0; }</style></head>
<body><iframe src="index.html" allow="fullscreen; clipboard-write"></iframe></body></html>
```

Everything works inside it. If you add a `sandbox` attribute to that frame, include at least `allow-scripts allow-same-origin allow-forms allow-popups`. Without `allow-same-origin`, the file can't save settings (you'd connect each time you open it) and Private mode can't show pages; Full mode still works.

### Paste it into a web page's HTML editor

[`dist/embed.html`](dist/embed.html) is the whole app as one block of plain HTML, with its CSS and JavaScript inside. Paste it into the HTML or "embed code" box of a site builder, blog editor or similar, and the app shows up in that page.

1. On GitHub, open `dist/embed.html` and click **Download raw file**, or **Copy raw file**.
2. In your editor, choose its HTML, code or embed option (not the normal text box), and paste the whole thing.

It's one `<iframe>` with the app inside it, so it doesn't load anything from elsewhere and can't clash with the page's own styles or scripts. It is 2 MB, so give it a moment to paste.

- The editor has to allow embedded HTML. Normal rich-text boxes usually remove frames and scripts; use the editor's HTML or embed feature.
- Some editors put embeds in a sandboxed frame. If that frame lacks `allow-same-origin`, the app can't save settings and Private mode can't show pages; Full mode still works.
- To change its size, edit `height:85vh;min-height:520px` at the start of the block.

### Load it from a CDN (jsDelivr)

The whole app is also built as one script, [`dist/simple-proxy.js`](dist/simple-proxy.js). Any page that loads it becomes the app, so you can host it on a CDN:

```html
<script src="https://cdn.jsdelivr.net/gh/pratheek3567/Simple-Proxy@main/dist/simple-proxy.js"></script>
```

[`cdn.html`](cdn.html) is a ready-made page that does just that. Keep it anywhere: your computer, a USB drive, or any website. Everything works the same as in `index.html`.

- **Why a script and not index.html:** jsDelivr serves `.html` files as plain text, so opening `index.html` from it shows its code. It serves `.js` files normally.
- **Updates:** jsDelivr caches `@main` for a while, so a new version can take up to a day to show up. To get it sooner, open `https://purge.jsdelivr.net/gh/pratheek3567/Simple-Proxy@main/dist/simple-proxy.js`. To stay on one version, put a commit ID in place of `main`.
- **Other CDNs:** any CDN that serves files from GitHub works with the same script. Some, like `rawcdn.githack.com`, serve `.html` files normally, so `index.html` works there directly too.
- Unlike `index.html`, this needs the internet to load the app itself.

### Open it as a data: link, a blob: link or in about:blank

The app doesn't need a file or a website. Three more ways to open it:

- **data: link.** [`dist/data-url.txt`](dist/data-url.txt) is the whole app as one `data:` link (1.1 MB; the app is packed inside it). Copy all of it, paste it into the address bar and press Enter. Browsers don't let pages or ordinary links open `data:` links, so it has to go through the address bar. A `data:` page can't save anything, so you'll enter the server and password each time, and bookmarks and history last until you close the tab.
- **Launcher.** [`dist/open.html`](dist/open.html) has the app inside it too, and three buttons: open it in a new **about:blank** tab, open it as a **blob:** link, or **copy the data: link**. Open the launcher from a file or a website. If nothing opens, allow pop-ups for it.
- **Your own code.** To write the app into an `about:blank` tab, or turn it into a `blob:` link, from your own page or script:

  ```js
  var w = window.open('about:blank');  // run this from a click, or pop-up blockers stop it
  fetch('https://cdn.jsdelivr.net/gh/pratheek3567/Simple-Proxy@main/index.html')
    .then(function (r) { return r.text(); })
    .then(function (html) {
      w.document.open(); w.document.write(html); w.document.close();   // about:blank
      // or: w.location = URL.createObjectURL(new Blob([html], { type: 'text/html' }));  // blob:
    });
  ```

  Any copy of `index.html` works as the `html`, not just the one on jsDelivr.

Things to know:

- **about:blank** and **blob:** tabs save settings, bookmarks and history like the page that opened them (they share its storage).
- A **blob:** link only works while the page that made it is open. Once the app is showing, it keeps working; only reloading that tab needs the launcher still open.
- Chrome and Edge won't let a `data:` page reach a server on your own computer or network (`localhost`, `192.168.x.x`). A server on the internet, like one on Render, works. For a server on your computer, use the launcher or `index.html`.

### Changing index.html

`index.html`, `dist/embed.html`, `dist/simple-proxy.js`, `dist/data-url.txt`, `dist/data-url-short.txt` and `dist/open.html` are built from [`src/app.html`](src/app.html). Edit that file, then run `npm run build` to bake libcurl.js (from [`vendor/libcurl.js`](vendor/libcurl.js)) back in. libcurl.js is by ading2210 and licensed under the LGPL-3.0-or-later.

The Wisp relay and WebSockets need the server's dependencies, so run `npm install` once if you start the server yourself. `start.bat`/`start.sh` and Render do this automatically.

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
| `TRUST_PROXY` | `false` | Set to `true` when the server runs behind a hosting proxy, so the wrong-password lockout sees each visitor's own address. Render is detected automatically. |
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

### Password protection

- After 5 wrong passwords within 15 minutes, that address is locked out for 5 minutes. This counts the login page, the forward proxy and the Private-mode relay together.
- The file tries to keep the key made from your password out of web addresses. It sends the key in a request body to `/__proxy/wisp-ticket` and gets back a random ticket that works for 15 minutes; only the ticket goes in the relay's address (`/wisp/t/<ticket>/`). The file renews tickets on its own, including after the server restarts.
- If something on the computer blocks that request, the file puts the key in the relay's address instead (`/wisp/<key>/`), as older versions did, so Private mode still works there.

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

The web proxy rewrites links, images, stylesheets, forms and JavaScript requests so that they stay inside the proxy. It also catches addresses that scripts set later (image and link properties, `setAttribute`, `srcset`, beacons, `EventSource`, workers), keeps cookies that scripts set separate per site, and passes WebSockets through. It works well for most news sites, articles, documentation, wikis and search results.

Very complex web apps may not work fully, including sites with Google or Microsoft logins, YouTube, and streaming or video-call sites. Games that need their own app, such as Roblox and Rocket League, can't be played through any web proxy: their websites load, but the games run in a desktop or console app. They use techniques that simple link rewriting can't handle, such as service workers and strict security checks. The forward proxy mode has none of these limits, because it passes traffic through without changing it.

## Use it responsibly

Follow the rules of the network you are on (school, work, public Wi-Fi) and the terms of the sites you visit. A proxy hides your browsing from the network, but the proxy's host can still see which sites you visit.

## License

MIT, except [libcurl.js](vendor/libcurl.js) (built into index.html), which is LGPL-3.0-or-later.

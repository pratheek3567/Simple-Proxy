# Simple Proxy

A web browser in a single file. Open it, enter the password, and browse any site inside it, with tabs, search, bookmarks and an optional VPN. 

## Getting started

1. On GitHub, open `index.html` and click **Download raw file** (the down arrow at the top right).
2. Save it anywhere (your Desktop, a USB drive) and double-click it.
3. Enter the server address (already filled in) and the password, then click **Connect**.
4. Type a site, or just ask something ("how tall is mount everest"), and press Enter.

**A password is required.** Without the right password the file doesn't open anything. After the password is accepted, the file asks whether to remember it on this computer. If you don't save it, the file asks for it each time it opens. A saved password is checked with the server every time the file opens: if the password was changed, or the server can't confirm it, the file asks for it again.

## What it can do

- **Browse inside the file.** Sites open below a toolbar with Home, Back, Forward, Reload and an address bar. Your tab never goes to the site itself.
- **Tabs.** **+** opens a tab, **×** closes one. Middle-click or Ctrl+click a link to open it in a background tab. Drag a tab to move it. Right-click a tab to reload, duplicate, mute or close it. **Alt+M** mutes a tab (🔇 on the tab; click it to unmute) and **Alt+U** reopens the last tab you closed.
- **Search like a browser.** Anything that isn't a web address is searched. Suggestions appear while you type, from the search engine and from your bookmarks and history. Choose the search engine on the home screen: DuckDuckGo, DuckDuckGo Lite, Brave Search, Startpage, Bing, Google or Yahoo. If one answers with a robot check instead of results, the search moves to the next engine by itself.
- **Bookmarks and history.** **☆** bookmarks a page. Bookmarks and your last 100 pages are on the home screen, with **Clear history**. They stay in your browser only.
- **VPN (optional).** Click **VPN** or press **Alt+V** to turn it on or off at once. Use your own VPN's SOCKS5 server, or let the file pick free public proxies. If the VPN is on but not working, nothing is sent until it works. **What sites see** shows the address sites see right now, and **New route** switches to a different route at once.
- **WebRTC is off in Private mode.** WebRTC connects straight from your computer rather than through the relay, so a site could learn your computer's address from it. Pages opened in Private mode don't get it (video calls in Private mode won't work).
- **Blocks ads and trackers.** In Private mode, requests to ad and tracking companies are dropped, so pages load faster and less of what you do is reported. Settings → General shows how many were blocked, and can turn it off.
- **Built-in viewers.** PDFs open in the browser's own PDF viewer. YouTube opens in a light player and search of its own in Private mode (YouTube's own pages are too heavy for it), with quality choice and "Show more". Pictures (click to see full size), videos, sound, and text files such as JSON, CSV and code open in a viewer with a **Save** button. Anything else can be saved.
- **Modern sites work:** sites built with JavaScript, logins, maps, embedded videos and widgets, live updates, and browser games such as Madalin Stunt Cars, Poki and multiplayer Slither.io, and live video on Twitch. Big games show their loading bar while they download.
- **Full screen.** **Alt+F** hides the tabs and toolbar.
- **Hide screen.** **Alt+B** turns the window black; press it again to come back. Click **hide screen** at the bottom of the home screen to pick another key (Alt+Q or Alt+Z), or to make it jump to a website of your choice instead.
- **Inspect tools.** **Alt+I** opens developer tools inside the page: elements, console, network and storage.
- **Settings.** The **⚙** button next to Home (or **Alt+S**) has everything in one place: mode, search engine, keyboard shortcuts, your server, and an **Experimental** section.
- **A game while pages load.** A slow page shows **Play Apple Catcher while you wait**. It tells you when your page is ready. The game belongs to the tab you started it from: switching tabs, going Home or opening Settings ends it, and **Alt+A** closes it at once and shows your page. Settings can turn the button off, or close the game by itself as soon as the page is ready.
- **Experimental engines.** Settings → **Scramjet or Ultraviolet** (beta) can open pages with **Scramjet** or **Ultraviolet** instead. They run from your server and need your browser to allow service workers, so they may not work on every computer.
- **Updates.** Settings → About shows your version and has **Check for updates**; the file also checks once a day and tells you when a new one is out. Opened as a file, **Update now** asks where to save: pick this same file to replace it, and it reloads with the new version. Opened from a website, it just loads again.
- **Back up your settings.** Settings → General → **Save backup** saves your bookmarks, history and settings to a file (without your password); **Restore** brings them back, in this or another copy of the file.
- **Remembers your settings:** mode, search engine, VPN, full screen and the hide-screen choice all come back the next time you open the file.

### Keyboard shortcuts

These also work while a site has focus.

| Keys | Does |
|---|---|
| Alt+L or Ctrl+L | Go to the address bar |
| Alt+R | Home |
| Alt+A | Back to the page you left for Home or Settings |
| Alt+← / Alt+→ | Back / forward |
| Alt+T / Alt+W | New tab / close tab |
| Alt+1 … Alt+9 | Switch to tab 1 … 8, or the last tab |
| Alt+S | Settings |
| Alt+V | VPN on / off |
| Alt+F | Full screen on / off |
| Alt+B | Hide screen (the key can be changed) |
| Alt+I | Inspect tools on / off |

### Two modes

| Mode | Good for |
|---|---|
| **Private** (default) | Most sites. Turn off **Run site scripts** for simpler, faster pages. |
| **Full** | Sites that don't work in Private mode. |

## Keeping the server awake

Free servers on Render fall asleep after about 15 minutes without visitors, and the first page after that waits up to a minute. Private mode doesn't wait: if your server doesn't answer within 8 seconds, it uses a public relay until your server is up, then goes back to it by itself (turn this off in Settings → Technical → **Backup relay**). The file knows several public relays, with the ones that also reach Reddit and Agar.io first), checks which ones answer on your network, and uses the fastest first. You don't pick a relay: the file always uses your server's, and a public one only while your server is down. The server keeps itself awake by visiting its own address every 10 minutes (set `KEEP_AWAKE=off` to stop that). As a backup, the repository also visits it on a schedule (`.github/workflows/keep-awake.yml`), but GitHub often runs that much less often than asked.

Stay on a host that runs a server all the time, like Render. Hosts such as Vercel and Netlify can't keep the connections the relay needs open, so the app wouldn't work there.

## If your server stops

Free hosts give a small allowance each month. Render's free plan includes 5 GB of data a month; when it runs out, Render **suspends** the server until the next month (the server's address then shows "This service has been suspended by its owner", and [dashboard.render.com](https://dashboard.render.com) says why). Adding a card there lifts the limit, at a cost per GB.

While your server doesn't answer, the file keeps working: a password that has worked on this computer before is accepted, and Private mode uses the public relays until the server is back. Only a real "wrong password" from the server locks the file. On the password screen, **Connect** with your password works even while the server is down: the file checks the password itself, then uses your backup server, or the public relays if that's down too.

**Backup server.** A second copy of the server runs on Fly.io (simple-proxy-1e6mua.fly.dev) with the same password. When the Render server doesn't answer, the file uses it, and only falls back to public relays if both are down. You can also pick it yourself: on the login screen (Server: Render or Fly.io) or any time in Settings → Technical → Server, which also shows which one is in use.

**Home server (no data limit).** `home-server/` runs the server on your own computer behind a free Cloudflare Quick Tunnel (no account, no card). Put `cloudflared.exe` (from github.com/cloudflare/cloudflared releases) in that folder, run `set-password.cmd` once, then `start.cmd`, and keep the window open. The tunnel's address changes each start, so it's posted to ntfy.sh signed with your password; copies of Simple Proxy with the password find it and use it before the Fly.io backup. If antivirus re-signs secure connections (Norton's Web Shield), pages fail with error 60, so the starter refuses to post the address until `node.exe` is excluded from that scanning.

**One password for everything.** Run `node tools/set-password.js` once and type the same password as `PROXY_PASSWORD` on your server, then `npm run build`. The file then keeps a slow, salted fingerprint of the password (not the password) and asks for it even when it goes through public relays without your server. You can also pick one of two public relays (wisp.freewisp.org, holywisp.fracit.al) at login or in Settings → Technical.

Game downloads use the most data, so the server stops sending them after **3 GB a month** (`GAME_MONTHLY_GB`, 0 = no limit) and game pages use a public relay instead. Game files are compressed on the way and kept in the browser after the first time.

## Other ways to open it

Besides `index.html`, the app comes as a block of HTML to paste into a site builder ([`dist/embed.html`](dist/embed.html)), a script ([`dist/simple-proxy.js`](dist/simple-proxy.js), see [`cdn.html`](cdn.html)), a link you can paste into the address bar ([`dist/data-url.txt`](dist/data-url.txt), or the short [`dist/data-url-short.txt`](dist/data-url-short.txt)), and a launcher page ([`dist/open.html`](dist/open.html)). Each still needs the password.

## What doesn't work

- Protected video (Netflix and similar).
- Some sites block shared addresses: Google Search may show a robot check (the search then moves to another engine), and Reddit refuses every public relay, so Reddit pages open in [Redlib](https://github.com/redlib-org/redlib) instead (same posts and comments; some pictures may not load).
- Some "Verify you are human" checks don't always pass.
- YouTube search always works, but videos play only if YouTube accepts the relay's address. It blocks the shared public relays ("Sign in to confirm you're not a bot"). The player then tries some free proxies and a Piped server, which often fail too. Your own server's relay, or your own VPN, is more likely to work.
- On CrazyGames the site works, but its games don't start yet.

## Use it responsibly

Follow the rules of the network you are on (school, work, public Wi-Fi) and the terms of the sites you visit.

## License

MIT. Third-party parts keep their own licenses, which are in the `vendor` folder. The experimental engines come from npm with their own licenses: Scramjet and libcurl-transport are AGPL-3.0, Ultraviolet and bare-mux are MIT.

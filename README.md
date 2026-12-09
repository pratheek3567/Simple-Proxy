# Simple Proxy

A private web browser in a single file. Open it, enter the password, and browse any site inside it, with tabs, search, bookmarks and an optional VPN.

## Getting started

1. On GitHub, open `index.html` and click **Download raw file** (the down arrow at the top right).
2. Save it anywhere (your Desktop, a USB drive) and double-click it.
3. Enter the server address (already filled in) and the password, then click **Connect**.
4. Type a site, or just ask something ("how tall is mount everest"), and press Enter.

**A password is required.** Without the right password the file doesn't open anything. After the password is accepted, the file asks whether to remember it on this computer. If you don't save it, the file asks for it each time it opens. A saved password is checked with the server every time the file opens: if the password was changed, or the server can't confirm it, the file asks for it again.

## What it can do

- **Browse inside the file.** Sites open below a toolbar with Home, Back, Forward, Reload and an address bar. Your tab never goes to the site itself.
- **Tabs.** **+** opens a tab, **×** closes one. Middle-click or Ctrl+click a link to open it in a background tab.
- **Search like a browser.** Anything that isn't a web address is searched. Suggestions appear while you type, from the search engine and from your bookmarks and history. Choose the search engine on the home screen: DuckDuckGo, DuckDuckGo Lite, Brave Search, Startpage, Bing, Google or Yahoo. If one answers with a robot check instead of results, the search moves to the next engine by itself.
- **Bookmarks and history.** **☆** bookmarks a page. Bookmarks and your last 100 pages are on the home screen, with **Clear history**. They stay in your browser only.
- **Hides your IP address.** Sites never see your own address.
- **VPN (optional).** Click **VPN** or press **Alt+V** to turn it on or off at once. Use your own VPN's SOCKS5 server, or let the file pick free public proxies. If the VPN is on but not working, nothing is sent until it works. **What sites see** shows the address sites see right now, and **New route** switches to a different route at once.
- **Encrypted.** In Private mode, pages are encrypted inside the file, so the server in between can't read them.
- **Modern sites work:** sites built with JavaScript, logins, maps, embedded videos and widgets, live updates, and browser games such as Madalin Stunt Cars. Big games show their loading bar while they download.
- **Full screen.** **Alt+F** hides the tabs and toolbar.
- **Hide screen.** **Alt+B** turns the window black; press it again to come back. Click **hide screen** at the bottom of the home screen to pick another key (Alt+Q or Alt+Z), or to make it jump to a website of your choice instead.
- **Inspect tools.** **Alt+I** opens developer tools inside the page: elements, console, network and storage.
- **Remembers your settings:** mode, search engine, VPN, full screen and the hide-screen choice all come back the next time you open the file.

### Keyboard shortcuts

These also work while a site has focus.

| Keys | Does |
|---|---|
| Alt+L or Ctrl+L | Go to the address bar |
| Alt+H | Home |
| Alt+← / Alt+→ | Back / forward |
| Alt+T / Alt+W | New tab / close tab |
| Alt+1 … Alt+9 | Switch to tab 1 … 8, or the last tab |
| Alt+V | VPN on / off |
| Alt+F | Full screen on / off |
| Alt+B | Hide screen (the key can be changed) |
| Alt+I | Inspect tools on / off |

### Two modes

| Mode | Good for |
|---|---|
| **Private** (default) | Most sites. Everything is encrypted inside the file. Turn off **Run site scripts** for simpler, faster pages. |
| **Full** | Sites that don't work in Private mode. |

## Admin page (server owner only)

Set `ADMIN_PASSWORD` on the server (a different password from the one users share), then open `/__proxy/admin` on the server's address, for example `https://your-server.onrender.com/__proxy/admin`. It asks for the admin password (any user name) and shows who is using the server: each user's address and browser, whether they're online now, when they were last seen, and the names of the sites they opened. Private mode pages are encrypted, so only site names are seen, not what's on them. The list is kept in memory and starts empty when the server restarts.

## Keeping the server awake

Free servers fall asleep after about 15 minutes without visitors, and the first page after that waits up to a minute. The repository visits the server every 10 minutes (`.github/workflows/keep-awake.yml`), so it stays awake. If your server has another address, change `SERVER` in that file.

## Other ways to open it

Besides `index.html`, the app comes as a block of HTML to paste into a site builder ([`dist/embed.html`](dist/embed.html)), a script ([`dist/simple-proxy.js`](dist/simple-proxy.js), see [`cdn.html`](cdn.html)), a link you can paste into the address bar ([`dist/data-url.txt`](dist/data-url.txt), or the short [`dist/data-url-short.txt`](dist/data-url-short.txt)), and a launcher page ([`dist/open.html`](dist/open.html)). Each still needs the password.

## What doesn't work

- Protected video (Netflix and similar).
- Some sites block shared addresses: YouTube may refuse to play videos, and Google Search may show a robot check (the search then moves to another engine).
- Some "Verify you are human" checks don't always pass.

## Use it responsibly

Follow the rules of the network you are on (school, work, public Wi-Fi) and the terms of the sites you visit.

## License

MIT. Third-party parts keep their own licenses, which are in the `vendor` folder.

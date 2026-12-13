# Simple Proxy

A web browser in a single file. Open it, enter the password, and browse sites inside it, with tabs, search, bookmarks, games and an optional VPN.

## Getting started

1. On GitHub, open `index.html` and click **Download raw file** (the down arrow at the top right).
2. Save it anywhere (your Desktop, a USB drive) and double-click it.
3. Enter the password and click **Connect**.
4. Type a site, or just ask something ("how tall is mount everest"), and press Enter.

**A password is required.** Without it the file doesn't open anything. After the password is accepted, the file asks whether to remember it on this computer.

## What it can do

- **Browse inside the file.** Sites open below a toolbar with Home, Back, Forward, Reload and an address bar. Your tab never goes to the site itself.
- **Tabs.** **+** opens a tab, **×** closes one. Middle-click or Ctrl+click a link to open it in a background tab. Drag a tab to move it. Right-click a tab to reload, duplicate, mute or close it. **Alt+M** mutes a tab and **Alt+U** reopens the last tab you closed.
- **Search like a browser.** Anything that isn't a web address is searched. Suggestions appear while you type, from the search engine and from your bookmarks and history. Choose the search engine on the home screen: DuckDuckGo, DuckDuckGo Lite, Brave Search, Startpage, Bing, Google or Yahoo. If one answers with a robot check instead of results, the search moves to the next engine by itself.
- **Sign in to sites.** Sites remember you while the file is open, so you can log in with your email or username and password and stay logged in as you move around the site. Tested: Roblox, Discord, Scratch and Spotify sign-in pages. If a site asks you to prove you're human, answer it like you normally would.
- **Bookmarks and history.** **☆** bookmarks a page. Bookmarks and your last 100 pages are on the home screen, with **Clear history**. They stay in your browser only.
- **Owner games.** The **Owner games** button (on the home screen, and the game-pad button next to Settings) lists games from the owner and his friends: Madalin Stunt Cars 2, PolyTrack Ranked and Rocketpult, each with **Play** and a link to its GitHub page. It opens like Settings, under your tabs, and **Alt+A** opens or closes it. More are on the way.
- **VPN (optional).** Click **VPN** or press **Alt+V** to turn it on or off at once. Use your own VPN, or let the file pick free public proxies. If the VPN is on but not working, nothing is sent until it works. **What sites see** shows the address sites see right now, and **New route** switches to a different route at once.
- **Blocks ads and trackers.** Requests to ad and tracking companies are dropped, so pages load faster and less of what you do is reported. Settings → General shows how many were blocked, and can turn it off.
- **Built-in viewers.** PDFs open in the browser's own PDF viewer. YouTube opens in a light player and search of its own, with quality choice and "Show more". Pictures, videos, sound and text files (JSON, CSV, code) open in a viewer with a **Save** button. Anything else can be saved.
- **Modern sites work:** sites built with JavaScript, logins, maps, embedded videos and widgets, live updates, and browser games, including online multiplayer games. Tested: YouTube (search and playback), Spotify, Roblox, Discord, the Scratch editor, GitHub, CrazyGames, Coolmath Games, Wikipedia and Hacker News, plus games and tools like JS Paint, Retro Bowl, Rocketpult, BitLife, Line Rider, Monkeytype, Keybr, GeoGuessr, Google Slides and Docs shared with anyone, and Google Drive files. Very big sites such as the Scratch editor can take a minute or two to open the first time.
- **Uses the fastest server.** It times your servers when it opens and uses the quickest one that answers (or the one you pick in Settings).
- **Owner controls.** From the owner's Admin View: messages pop up in the middle of the screen (the owner sees who read them), and **limit access** can turn off, for one person, searching or single search engines, Full or Private mode, Owner games, Settings, the VPN, Scramjet and Ultraviolet, site scripts, Inspect tools, Hide screen, Apple Catcher, changing the server and sending suggestions; keep the ad blocker on; cap how many tabs are open; block chosen sites; set minutes a day for the whole thing or for single sites; or set the hours it can be used each day. The owner can also see each person's open tabs and close one, kick someone out, send warnings that block after a set number, put people in groups, and see daily and weekly reports of time and top sites. Each person sees their own internet address and server under the toolbar.
- **Keeps going when a server is down.** The file switches to another route by itself and comes back when the server is up again.
- **Full screen.** **Alt+F** hides the tabs and toolbar.
- **Hide screen.** **Alt+B** turns the window black; press it again to come back. In Settings → Keyboard shortcuts you can give it any key, or make it jump to a website of your choice instead.
- **Inspect tools.** **Alt+I** opens developer tools inside the page: elements, console, network and storage.
- **Find in page.** **Ctrl+F** or **Alt+K** opens a find bar: it counts the matches, and Enter / Shift+Enter jump between them.
- **Skins.** Settings → General → Look: Dark, Midnight, Forest, Grape, Sunset, Ocean, Light and High contrast.
- **Settings.** The **⚙** button next to Home (or **Alt+S**) has everything in one place: mode, search engine, keyboard shortcuts and more.
- **A game while pages load.** A slow page shows **Play Apple Catcher while you wait** (or press **Alt+C**), and tells you when your page is ready. Esc closes the game and shows your page. Turn it on or off in Settings → Keyboard shortcuts.
- **Suggestions.** Settings → Suggestions sends an idea or a problem straight to the owner.
- **Updates.** Settings → About shows your version and has **Check for updates**; the file also checks once a day and tells you when a new one is out. Opened as a file, **Update now** asks where to save: pick this same file to replace it, and it reloads with the new version.
- **Back up your settings.** Settings → General → **Save backup** saves your bookmarks, history and settings to a file (without your password); **Restore** brings them back, in this or another copy of the file.
- **Remembers your settings:** mode, search engine, VPN, full screen and the hide-screen choice all come back the next time you open the file.

### Keyboard shortcuts

These also work while a site or game has focus. Every one can be changed in Settings → Keyboard shortcuts (click it, then press the new key), and **Reset to default** puts them all back.

| Keys | Does |
|---|---|
| Alt+L or Ctrl+L | Go to the address bar |
| Alt+R | Home |
| Alt+P | Back to the page you left for Home, Settings or Owner games |
| Alt+A | Owner games |
| Alt+C | Apple Catcher (while a page loads) |
| Alt+← / Alt+→ | Back / forward |
| Alt+T / Alt+W | New tab / close tab |
| Alt+1 … Alt+9 | Switch to tab 1 … 8, or the last tab |
| Alt+S | Settings |
| Alt+V | VPN on / off |
| Alt+F | Full screen on / off |
| Alt+B | Hide screen |
| Alt+I | Inspect tools on / off |
| Ctrl+F or Alt+K | Find in page |

### Two modes

| Mode | Good for |
|---|---|
| **Private** (default) | Most sites. Turn off **Run site scripts** for simpler, faster pages. |
| **Full** | Sites that don't work in Private mode. |

If Chrome shows **"This page has been blocked by Chrome"** in Full mode, a setting or extension on that computer (usually from a school or work) blocks it. Use Private mode there.

## Other ways to open it

Besides `index.html`, the app also comes as a block of HTML to paste into a site builder, a script, a link you can paste into the address bar, and a launcher page (all in the `dist` folder). Each still needs the password.

## What doesn't work

- Protected video (Netflix and similar).
- Signing in with Google, and Gmail: Google refuses sign-ins from inside another page. Sites where you sign in with your own email and password work.
- ChatGPT, Claude and other sites that open with a "Just a moment…" check page: that check doesn't pass here, so the site doesn't open.
- Some sites show a robot check, and some "Verify you are human" checks don't pass.
- Pages that are themselves proxies (they open other sites inside them) don't open inside Simple Proxy. Open them in a normal tab.
- YouTube search always works, but some videos don't play when YouTube refuses the connection.

## Use it responsibly

Follow the rules of the network you are on (school, work, public Wi-Fi) and the terms of the sites you visit.

## License

MIT. Third-party parts keep their own licenses, which are in the `vendor` folder and `package.json`.

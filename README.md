| README | [Proxy Settings](Proxy%20Settings.md) | [MIT license](LICENSE) |
| :---: | :---: | :---: |

# Simple Proxy

A web browser in a single file. Open it, enter the password, and browse sites inside it, with tabs, search, bookmarks, games and an optional VPN.

## Getting started

**[Open Simple Proxy](https://pratheek3567.github.io/Simple-Proxy/)** in your browser, with nothing to download. Or keep it as a file:

1. **[Download Simple Proxy](https://simple-proxy-production-d7b6cc76.up.railway.app/download)** (one file, always the newest).
   If that link doesn't answer, get the **[ZIP](https://github.com/pratheek3567/Simple-Proxy/archive/refs/heads/main.zip)**, unzip it and use `index.html` inside.
   Don't use GitHub's own **Download raw file** button: it often saves a small page that says **Error 503** instead of the real file.
2. Save it anywhere (your Desktop, a USB drive) and double-click it.
3. Enter the password and click **Connect**.
4. Type a site, or just ask something ("how tall is mount everest"), and press Enter.

**A password is required.** Without it the file doesn't open anything. After the password is accepted, the file asks whether to remember it on this computer.

## What it can do

- **Browse inside the file.** Sites open below a toolbar with Home, Back, Forward, Reload and an address bar. Your tab never goes to the site itself.
- **Tabs.** **+** opens a tab, **×** closes one. Middle-click or Ctrl+click a link to open it in a background tab. Drag a tab to move it. Right-click a tab to reload, duplicate, mute or close it. **Alt+M** mutes a tab and **Alt+U** reopens the last tab you closed. Background tabs stay loaded, so going back to one is instant; turn off **Keep background tabs loaded** (Settings → General) to save memory.
- **Pinned tabs and tab groups.** Right-click a tab to pin it: pinned tabs stay small, at the front, and can't be closed by accident. **Add to a new group** puts tabs together under a name and a color; click the name to fold the group away.
- **Split view.** **Alt+H** shows two sites side by side. You can also drag a tab onto the left or right half of the page. Drag the line in the middle to make one side wider.
- **Tools button** (the four squares in the toolbar):
  - **Reader (Alt+E)** shows just the text and pictures of an article, with your choice of size, font and color. **Read aloud (Alt+O)** reads it to you and marks where it is.
  - **Dark websites (Alt+D)** turns every site dark. Sites that are dark by themselves stay as they are, and you can leave single sites out.
  - **Notes and to-do (Alt+N)** opens a panel next to the page. It saves by itself, in your browser only.
  - **Screenshot (Alt+Z)** takes a picture of what's on the screen or the whole page, to copy or save.
  - **Downloads (Alt+J)** lists the files you saved, with their progress. You can also paste a link to save its file.
  - **Does it work? (Alt+Y)** is a list of about 130 sites: works, partly or doesn't work, and why. Everyone who uses the same server can add their answer.
  - **Site tweaks (Alt+`)** adds your own CSS or JavaScript to a site.
  - **Feeds (Alt+\\)** shows the headlines of RSS and Atom feeds, also on the home screen.
  - **Hide parts** removes a pop-up, a banner or anything else you click on a page, and can remember it for that site. Settings → General brings it back.
  - **Fix this site** tries other ways of opening a site that doesn't work, one after the other, and remembers the one you say works.
- **Sites fix themselves.** When a site doesn't open, or a part of it doesn't work, other ways are tried, only for that site. If nothing works, a message says why. Settings → General turns it off.
- **Lighter mode** (Settings → General) is for Chromebooks and slow computers: less runs at the same time and tabs you leave are unloaded.
- **Sync between computers.** Settings → Files and backup gives you a code. Type it on another computer to have the same bookmarks, home screen, notes and settings there. It needs a server.
- **Your own home screen.** Choose the buttons, their order, the clock (12 or 24 hours), a color or picture behind it (your own, one from a web address, or a random photo from picsum.photos), and what shows below.
- **Search like a browser.** Anything that isn't a web address is searched. Suggestions appear while you type, from the search engine and from your bookmarks and history. Choose the search engine with the small button in the address bar: DuckDuckGo, DuckDuckGo HTML, DuckDuckGo Lite, Brave Search, Startpage, Bing, Google, Yahoo, or one you add yourself. If one answers with a robot check instead of results, the search moves to the next engine by itself.
- **Site info.** The lock in the address bar shows a page's cookies and saved copies, and can delete them. You can also bring over your own sign-in for that one site, as cookies or localStorage.
- **Right-click menus** for links, pictures, selected text and tabs: open in a new tab, copy, save, search, print, translate and more. **Shift + right-click** opens the browser's own menu, with its spelling suggestions.
- **Translate (Alt+G)** turns a page into your language, or just the words you marked. The words go to Google Translate.
- **Sign in to sites.** Sites remember you while the file is open, so you can log in with your email or username and password and stay logged in as you move around the site. Tested: Roblox, Discord, Scratch and Spotify sign-in pages. If a site asks you to prove you're human, answer it like you normally would.
- **Bookmarks and history.** **☆** bookmarks a page. The bookmarks bar can be shown or hidden, and bookmarks can be added, edited and moved. The last 2,000 sites you opened are in the history on the home screen, with **Clear history**. They stay in your browser only.
- **Games.** The **Games** button (on the home screen, and the game-pad button next to Settings) lists games from the owner and his friends: Madalin Stunt Cars, Tag, PolyTrack Ranked and Rocketpult, each with a link to its GitHub page. Under them are thousands of free games from Scratch and js13kGames, with a search and kinds to pick from. It opens like Settings, under your tabs, and **Alt+A** opens or closes it. Games and pages you have opened also work without internet, except online games and videos.
- **VPN (optional).** Click **VPN** or press **Alt+V** to turn it on or off at once. Use your own VPN, or let the file pick free public proxies. If the VPN is on but not working, nothing is sent until it works. **What sites see** shows the address sites see right now, and **New route** switches to a different route at once.
- **Blocks ads and trackers.** Requests to ad and tracking companies are dropped, so pages load faster and less of what you do is reported. Settings → General shows how many were blocked, and can turn it off.
- **Built-in viewers.** PDFs open in a viewer of its own with pages, zoom, search and printing. Pictures can be zoomed and dragged. Long videos and songs load in pieces, so they start sooner and you can jump ahead. Text files (JSON, XML, code) are shown with line numbers, and CSV files as a table. Each has a **Save** button, and the picture and PDF viewers and the loading in pieces can be turned off in Settings → Files and backup. YouTube opens in a light player and search of its own, with quality choice and "Show more".
- **Text from pictures (Alt+X)** reads the words in a picture or a scanned PDF, in about 100 languages. It fetches its reader (about 8 MB) the first time you use it.
- **Modern sites work:** sites built with JavaScript, logins, maps, embedded videos and widgets, live updates, and browser games, including online multiplayer games. Tested: YouTube (search and playback), Spotify, Roblox, Discord, the Scratch editor, GitHub, CrazyGames, Coolmath Games, Wikipedia and Hacker News, plus games and tools like JS Paint, Retro Bowl, Rocketpult, BitLife, Line Rider, Monkeytype, Keybr, GeoGuessr, Google Slides and Docs shared with anyone, and Google Drive files. Very big sites such as the Scratch editor can take a minute or two to open the first time.
- **Has a backup server.** It uses the main server, and the backup when that one is down (or the one you pick in Settings). Games always use the main one.
- **Keeps going when a server is down.** It carries on by itself and goes back to normal when the server is up again.
- **Full screen.** **Alt+F** hides the tabs and toolbar.
- **Hide screen.** **Alt+B** turns the window black; press it again to come back. In Settings → Keyboard shortcuts you can give it any key, or make it jump to a website of your choice instead.
- **Auto-lock.** Settings can ask for your password when nobody used the computer for a while. Your tabs stay open behind it. **Alt+]** locks right away.
- **Mini-player.** **Alt+[** keeps a YouTube video playing in a small window while you use other tabs.
- **Inspect tools.** **Alt+I** opens developer tools inside the page: elements, console, network and storage.
- **Find in page.** **Ctrl+F** or **Alt+K** opens a find bar: it counts the matches, and Enter / Shift+Enter jump between them.
- **Look.** Settings → General: the skins Dark, Midnight, Forest, Grape, Sunset, Ocean, Light and High contrast, and the letters.
- **Settings.** The **⚙** button next to Home (or **Alt+S**) has everything in one place: mode, search engine, keyboard shortcuts and more.
- **A game while pages load.** A slow page shows **Play Apple Catcher while you wait** (or press **Alt+C**), and tells you when your page is ready. Esc closes the game and shows your page. Turn it on or off in Settings → Keyboard shortcuts.
- **Help.** The **?** at the bottom right of every page (or **Alt+/**) answers questions about a setting, a game, a site or Simple Proxy itself. **Show me where** flashes a red box around it, and **Do it for me** changes it, with **Undo**. You can also tell it what to do ("open YouTube", "mute this tab", "make it as private as possible", "this page isn't working"). Other questions are answered too: math, the time, and facts from Wikipedia. If an answer is wrong, highlight the wrong part and send it to the owner.
- **Suggestions.** Settings → Suggestions sends an idea or a problem straight to the owner.
- **Updates.** Settings → About shows your version and has **Check for updates**; the file also checks once a day and tells you when a new one is out. **Update now** gets the new version from this GitHub page and uses it from then on, with your settings. **Use my file's version** goes back, and so does the file by itself if a new version can't start.
- **Back up your settings.** Settings → Files and backup → **Save backup** saves your bookmarks, history, servers and settings to a file (without your password); **Restore** brings them back, in this or another copy of the file. With **Logins in the backup** on, it also holds your open tabs and the logins of your sites, so keep that file to yourself.
- **Full reset.** Settings → Files and backup → **Full reset** puts everything back to how it was at the start, for when something goes wrong. It also works from the start screen.
- **Remembers your settings:** mode, search engine, VPN, full screen and the hide-screen choice all come back the next time you open the file.

### Keyboard shortcuts

These also work while a site or game has focus. Every one can be changed in Settings → Keyboard shortcuts (click it, then press the new key), and **Reset to default** puts them all back.

| Keys | Does |
|---|---|
| Alt+L or Ctrl+L | Go to the address bar |
| Alt+R | Home |
| Alt+P | Back to the page you left for Home, Settings or Games |
| Alt+A | Games |
| Alt+C | Apple Catcher (while a page loads) |
| Alt+← / Alt+→ | Back / forward |
| Alt+T / Alt+W | New tab / close tab |
| Alt+Q | New temporary tab |
| Alt+H | Split view |
| Alt+E / Alt+O | Reader / read aloud |
| Alt+D | Dark websites on / off |
| Alt+G | Translate the page |
| Alt+N | Notes and to-do |
| Alt+Z | Screenshot |
| Alt+X | Text from a picture |
| Alt+J | Downloads |
| Alt+Y | Does it work? |
| Alt+U / Alt+M | Reopen the last closed tab / mute the tab |
| Alt+1 … Alt+9 | Switch to tab 1 … 8, or the last tab |
| Alt+S | Settings |
| Alt+V | VPN on / off |
| Alt+; | Switch route, for a page that is stuck |
| Alt+' | Switch transport, for a page that is stuck |
| Alt+. | Open the page in the interactive browser (needs a page renderer) |
| Alt+, | Play or pause the song from Spotify |
| Alt+F | Full screen on / off |
| Alt+B | Hide screen |
| Alt+/ | Ask for help |
| Alt+I | Inspect tools on / off |
| Ctrl+F or Alt+K | Find in page |
| Ctrl+P | Print the page |

### Two modes

| Mode | Good for |
|---|---|
| **Private** (default) | Most sites. Turn off **Run site scripts** for simpler, faster pages. |
| **Full** | Sites that don't work in Private mode. |

If Chrome shows **"This page has been blocked by Chrome"** in Full mode, a setting or extension on that computer (usually from a school or work) blocks it. Use Private mode there.

## What doesn't work

- Protected video and music (Netflix and similar). On Spotify, the play buttons play the song from YouTube instead.
- Video and voice calls. Teams opens in Private mode and its sign-in page works (signing in with a real account wasn't tested), but calls don't: pages here can't get your microphone or camera.
- Signing in with Google, and Gmail: Google refuses sign-ins from inside another page. With a page renderer of your own, both open in the interactive browser instead; Google may still refuse there. Sites where you sign in with your own email and password work.
- Sites that open with a "Just a moment…" check page: some of them don't let you through. Claude and Character.AI stop at their sign-in. ChatGPT, Gemini and Perplexity open.
- Some sites show a robot check, and some "Verify you are human" checks don't pass.
- Pages that are themselves proxies (they open other sites inside them) don't open inside Simple Proxy. Open them in a normal tab.
- YouTube search always works, but some videos don't play when YouTube refuses the connection.

## Use it responsibly

Follow the rules of the network you are on (school, work, public Wi-Fi) and the terms of the sites you visit.

## License

MIT. Third-party parts keep their own licenses, which are in the `vendor` folder and `package.json`: [Epoxy](https://github.com/MercuryWorkshop/epoxy-tls), [libcurl.js](https://github.com/ading2210/libcurl.js) with OpenSSL, [pdf.js](https://github.com/mozilla/pdf.js), [Tesseract.js](https://github.com/naptha/tesseract.js), Font Awesome, JetBrains Mono, Space Grotesk and [ISO-639-1](https://github.com/meikidd/iso-639-1). Epoxy is AGPL-3.0 and libcurl.js is LGPL-3.0; their folders have the source and the changes, as those licenses ask.

| [README](https://github.com/pratheek3567/Simple-Proxy#readme) | Proxy Settings | [MIT license](LICENSE) |
| :---: | :---: | :---: |

# Proxy Settings

What each setting does and how it is set when you first open the file.

Open Settings with the gear button or Alt+S. The tabs below are in the same order as in the app. To find one quickly, type a word in the search box at the top of Settings.

## What is in here

- [Quick answer for a school Chromebook](#quick-answer-for-a-school-chromebook): The few settings worth changing
- [1. General](#1-general): Mode, colors, search, ads, tabs, lighter mode
- [2. Privacy and data](#2-privacy-and-data): What sites can learn, logins, saved files
- [3. Files and backup](#3-files-and-backup): PDFs, pictures, videos, backup, sync, full reset
- [4. Keyboard shortcuts](#4-keyboard-shortcuts): All Alt keys, hide screen, Apple Catcher
- [5. Technical](#5-technical): Server, relay, speed. Mostly leave alone
- [6. Scramjet or Ultraviolet](#6-scramjet-or-ultraviolet): Other engines for a site that won't work
- [7. Suggestions](#7-suggestions): Write to the owner
- [8. What's new](#8-whats-new): What was added, newest first
- [9. About](#9-about): Version and updates
- [When something goes wrong](#when-something-goes-wrong): What to try, in order
- [What the settings can't do](#what-the-settings-cant-do): Worth reading once

## Quick answer for a school Chromebook

School Chromebooks usually have a slow processor and little memory. Everything works without changing anything, but these help:

| Change this | Where | Why |
| --- | --- | --- |
| **Lighter mode: on** | General | The most useful one. Uses less memory and less processor, so the Chromebook freezes less. |
| **Keep "Block ads and trackers" on** | General | Less to download, so pages open faster. |
| **Sync: turn on** | Files and backup | Same bookmarks and notes at home and at school. |
| **Save a backup now and then** | Files and backup | Some schools erase Chromebooks when you sign out. A backup brings your things back. |
| **Keep sites' data: off, only if you share the Chromebook** | Privacy and data | The next person doesn't find your logins. |

Leave the whole Technical tab as it is unless something doesn't work.

[Back to the top](#proxy-settings)

## 1. General

**The ? at the bottom right of every page** opens a small help chat. Ask about a setting, a game, a site or how something here works. **Show me where** takes you there and flashes a red box for 2 seconds. **Do it for me** changes it, and **Undo** puts it back. You can also give it orders, such as "open YouTube", "take a screenshot", "clear my history" or "make it faster"; it asks first before deleting anything or changing several settings. "This page isn't working" looks at the open page. **Something wrong?** sends a bad answer to the owner. It closes with Esc.

### Mode

| Setting | At first | What it does |
| --- | --- | --- |
| **Private** | Chosen | The normal way to open sites. Most sites work. |
| **Full** |  | Your server loads the page instead. |
| **Run site scripts in Private mode** | On | Lets sites run their own code: menus, videos, games, logins. |

### Look

| Setting | At first | What it does |
| --- | --- | --- |
| **Skin** | Dark | The app's colors: Dark, Midnight, Forest, Grape, Sunset, Ocean, Light, High contrast. |
| **Dark websites** | Off | Makes websites dark too. |
| **Letters** | This computer's | The font of the app's own words. |
| **Christmas and snow** | In December | Snow, hills and lights on the home screen, in Settings and on the games page. Pick In December, Always or Off. In Lighter mode nothing moves. |

### Search

| Setting | At first | What it does |
| --- | --- | --- |
| **Search engine** | DuckDuckGo HTML | Which search is used when you type words instead of an address. One that asks for a robot check is skipped for 15 minutes, and searches go to another. Pick it again to try it sooner. |

### Ads and trackers

| Setting | At first | What it does |
| --- | --- | --- |
| **Block ads and trackers** | On | Removes ads and companies that follow you around, but keeps buttons a site needs (log in, search, menus, share). Private mode only. |

### Browsing

| Setting | At first | What it does |
| --- | --- | --- |
| **Bookmarks bar** | Off | A row with your bookmarks under the address bar. |
| **Right-click menu** | On | The app's own menu: open, copy, save, search, translate. |
| **Spell check** | On | Underlines misspelled words. |
| **Translate to** | English | The language that Alt+G translates pages into. |
| **Help button** | On | The ? at the bottom right of every page. Alt+/ works with it off too. |
| **Questions about the page** | On | You can ask the help about the page that's open, like "What is this page about?". It reads the page on this computer and sends it nowhere. Off: it only shows which site you're on. |
| **Answer other questions** | On | The help also answers questions that aren't about Simple Proxy. It looks them up on Wikipedia and Wikidata, without your cookies. Off: only Simple Proxy, math and the time. |
| **Reopen my tabs** | On | Your tabs come back next time. |
| **Ephemeral session mode** | Off | Cookies, logins, sites' data, game saves, history and tabs stay in memory only, and are gone when you close or reload the page. What you saved before isn't touched, and comes back when you turn it off. Settings, bookmarks and notes are kept. Private mode only. |
| **Lighter mode** | Off | Unloads tabs you leave (they come back at the same place), loads fewer things at once, makes silent videos wait until you press play, and turns off the app's animations. |
| **Keep background tabs loaded** | On | Going back to a tab is instant, but every open tab uses memory. |
| **Hidden parts of sites** | Empty | The list of things you hid with Tools → Hide parts. Remove one here to see it again. |
| **Fix sites by itself** | On | When a site doesn't open, SP tries other Private mode settings (likeliest fix first) until it does. If only a part doesn't work, like a picture, a video or a chat, SP gets that part another way. Only for that site. If nothing works, a pop-up says why. |
| **Graphics fingerprint protection** | On | Sites can recognize your computer by how it draws, its sound, graphics card, processor and memory. On: they get common answers, and drawings that differ invisibly on each site and each time you open SP. Robot checks (reCAPTCHA, hCaptcha, Cloudflare) get the real ones. Turn it off if a game looks wrong or runs slowly, then reload the page. |
| **Spotify songs from YouTube** | On | Spotify's own music can't play in Private mode. Its play buttons find the song on YouTube and play it from there, with a small bar under the address bar. Next, previous, volume and the place in the song work from Spotify's player bar too. Now and then it finds another version. Alt+, plays or pauses. |
| **Auto-lock after inactivity** | Off | Asks for your password when nobody used the mouse or keyboard for 5, 15 or 30 minutes. Your tabs stay open behind the lock and come back as they were. **Lock now** and Alt+] lock right away. Pages in Full mode can't tell the mouse is moving, so there it can lock while you read. A copy without a password can't be locked. |
| **Site tweaks (CSS / JS)** | None | Your own CSS or JavaScript for a site, such as example.com, or * for all sites. Each rule has its own switch. Also in Tools and with Alt+`. Private mode only. Only paste JavaScript you trust: it can see what you type on that site. Your rules are in the backup. |
| **Feed reader** | On | The address of an RSS or Atom feed opens as a list of headlines. Feeds you add show their newest headlines on the home screen. Also in Tools and with Alt+\\. |
| **Site warnings and tips** | On | Private mode warns you once when you open a bank, payment or exam site: signing in there through a proxy can lock your account or flag your exam. A button opens the real site in a normal tab. On Reddit it offers Redlib, which needs no account but is often busy or blocks relays. (If Reddit blocks the connection, a notice says so even when this is off.) |
| **Say when a page is stuck** | On | A page that keeps loading, stays on a robot check, or has a part that only runs on its own site gets a small notice at the top. **Open in normal tab** opens the real site, without Simple Proxy. **Switch route** opens it through another connection. On a robot check there are also **Try page renderer** (if you set one in Technical), **Try Scramjet** and **Try Ultraviolet** (not while the VPN is on). They usually don't get past a robot check, so the normal tab comes first. **Google sign-in:** Google doesn't allow it here, so its window doesn't open. The notice says to use your email and password on the site, and has a button to open the site in a normal tab if you still need to set a password. **YouTube:** when a video doesn't play, the notice has Switch route and Switch transport. |
| **Fixed sites** | Empty | Sites where SP or Tools → Fix this site found a better way to load them. Click one to undo it. |
| **Ad blocking paused on** | Empty | Sites where you paused ad blocking. |

[Back to the top](#proxy-settings)

## 2. Privacy and data

### Privacy

| Setting | At first | What it does |
| --- | --- | --- |
| **Block WebRTC** | On | WebRTC is for video calls and some multiplayer games. It connects straight from your computer, so a site could see your real internet address. If you need it, a TURN server of your own keeps your address out of it in Private mode: see [Calls through a TURN server](#calls-through-a-turn-server). |
| **Separate cookies for each site** | On | A company with a piece on many sites gets different cookies on each one, so it can't connect them. If a sign-in box or comments inside a site stop working: right-click the tab and pause ad blocking there. To add cookies of your own to one site, click the lock in the address bar, then **Import session** (see [Bring a sign-in over](#bring-a-sign-in-over)). |
| **Isolate tab storage** | Off | On: each new tab starts signed out, with its own cookies and site data, so sites can't connect your tabs. A tab that a page opens shares with that page, so sign-in windows work. Its logins are gone when you close it or SP, and those tabs don't use saved files or work without internet. Off: your tabs share logins. Private mode only. |
| **Clean links** | On | Takes out the codes in links that tell a site where you came from, like fbclid and utm_source. Sign-in and check codes stay, and a link with a signature is left whole. |
| **Ask sites not to sell your data** | On | Sends every site the Global Privacy Control signal. Some have to follow it by law, others ignore it. |
| **Hide browser fingerprint** | Off | On: sites also get common answers for your screen size, connection and battery, and not the exact version of your browser and system. That also counts when a site asks for more about your browser with each request. Drawings, sound and graphics card have their own switch in General. Some sites may ask more often if you're a robot; robot checks themselves get the real answers. Your time zone, language and fonts still show. |
| **Sec-Fetch and Referer headers** | On | Tells a site which page you came from, as every browser does. Off: a robot check inside a page still gets the page's site name. |
| **What other sites learn** | Normal | Normal: nothing about where you came from when you go to another site, and only the site's name for videos and pictures inside a page. Nothing at all: some videos and pictures won't load. Robot checks inside a page always get its site name. |
| **Only your main language** | On | Sites see just your first language, not the whole list. Robot checks see all of them. |
| **Site icons** | On | The little pictures on tabs and buttons. |
| **Browser that sites see** | This browser | Lets a site think you use another browser or a phone. |
| **Connection log** | Off | Writes every request to the browser's console, for finding problems. |

### Sites' data

| Setting | At first | What it does |
| --- | --- | --- |
| **Keep sites' data** | On | Remembers logins, site settings and game saves. |
| **Service workers** | On | A helper some sites use to open faster. |
| **Saved copies of files** | On | Keeps pictures and styles, so the same site opens faster next time. |
| **Works without internet** | On | Pages and games you open are kept on this computer and also open with no internet. Not kept: sign-in, bank and mail pages, temporary tabs, and videos. Delete empties it. To turn off one site: the button left of the address, then Turn off. |
| **Forget all** | Button | Signs you out of every site and removes their data. |

For just one visit, open a temporary tab: Alt+Q, or right-click the + button. It starts signed out, and its logins and site data are gone when you close it. History still lists the pages.

[Back to the top](#proxy-settings)

## 3. Files and backup

### Files and pictures

| Setting | At first | What it does |
| --- | --- | --- |
| **PDF viewer** | On | Opens PDFs inside the app, with find, dark pages and screenshots. |
| **Picture viewer** | On | Zoom with the wheel or two fingers, drag to move. |
| **Long videos in pieces** | On | Videos start sooner and you can skip ahead. |
| **Text from pictures** | On | Copies the words out of a photo, scan or screenshot. Works on your computer, nothing is sent. |

### Backup

| Setting | At first | What it does |
| --- | --- | --- |
| **Save backup / Restore** | Buttons | Puts your bookmarks, history, settings and open tabs in one file. Your password isn't in it. |
| **Logins in the backup** | Off | Puts your site logins in that file too. |
| **Game saves in the backup** | Off | Puts your progress in games in that file too, so you can go on playing on another computer. The file can get big, up to about 120 MB. Without Logins in the backup, anything that looks like a login is left out. |
| **Sync between computers** | Off | Keeps bookmarks, home screen, notes and settings the same everywhere. Not history or tabs. Logins only if you turn that on, too. |
| **Logins as well** | Off | Shows up when Sync is on. Brings your site logins to your other computers, locked with your sync code before they leave this one. Turn it on at each computer. Banks and temporary tabs are left out, and a site that is open in a tab is updated after you close it. Some sites notice the other computer and ask you to sign in again. Don't use it on a shared computer. |
| **Full reset** | Button | Puts everything back like the first day. |

[Back to the top](#proxy-settings)

## 4. Keyboard shortcuts

To change a key, click it and press the new one. Reset to default puts them all back. Shortcuts on (on at first) can be turned off when a game needs the Alt key itself.

| Moving around |  | Reading |  | Tools and app |  |
| --- | --- | --- | --- | --- | --- |
| **Address bar** | Alt+L | **Reader (just the text)** | Alt+E | **Settings** | Alt+S |
| **Back** | Alt+← | **Read aloud** | Alt+O | **Notes and to-do** | Alt+N |
| **Forward** | Alt+→ | **Dark websites** | Alt+D | **Screenshot of the page** | Alt+Z |
| **New tab** | Alt+T | **Translate** | Alt+G | **Text from a picture** | Alt+X |
| **Close tab** | Alt+W | **Find in page** | Alt+K | **Downloads** | Alt+J |
| **New temporary tab** | Alt+Q |  |  |  |  |
| **Reopen closed tab** | Alt+U | **Zoom in** | Alt+= | **Does it work? list** | Alt+Y |
| **Tab 1 to 9** | Alt+1 to 9 | **Zoom out** | Alt+- | **Games** | Alt+A |
| **Split view** | Alt+H | **Normal size** | Alt+0 | **VPN** | Alt+V |
| **Home** | Alt+R | **Full screen** | Alt+F | **Inspect the page** | Alt+I |
| **Switch route** | Alt+; | **Switch transport** | Alt+' | **Interactive browser** | Alt+. |
| **Play or pause the song** | Alt+, | | | | |
| **Lock** | Alt+] | **Mini-player** | Alt+[ | **Site tweaks** | Alt+` |
| **Feeds** | Alt+\\ | | | | |
| **Back to the page** | Alt+P | **Mute the tab** | Alt+M | **Hide screen** | Alt+B |
| **Ask for help** | Alt+/ | | | | |

On a school Chromebook: the ones worth learning are Alt+L, Alt+T, Alt+W and Alt+E. If ChromeOS already uses a key for something else, pick a different one here.

| Setting | At first | What it does |
| --- | --- | --- |
| **Hide screen** | Black screen | Alt+B covers the app with a black screen, or opens a website you choose. Press it again to come back from the black screen. |
| **Game while pages load** | On | Offers Apple Catcher while a page loads (Alt+C). |
| **Close the game when the page is ready** | Off | Goes to your page as soon as it has loaded. |

[Back to the top](#proxy-settings)

## 5. Technical

You can leave this whole tab alone. The app picks what works best by itself. It's here for when something doesn't work.

### Where it connects

| Setting | At first | What it does |
| --- | --- | --- |
| **Server** | Automatic | Which of your own servers is used. Automatic starts with Oracle and sends games through Railway. When Oracle is down it uses Railway, and Render only when both are down. |
| **Fastest server for each site** | On | With Server on Automatic, a site you open for the first time goes through the server that reaches it fastest, and stays with it. Off: one server for every site, except games. |
| **Private-mode relay** | Your server's | The connection Private mode goes through. |
| **Backup relay** | On | Uses a public one when your server is asleep or down. |
| **VPN** | Off | Set from the VPN button in the toolbar, or Settings, Technical. Sites see an address in another place. Takes a SOCKS5 or HTTP server, or **My server's gateway** if you set one on your own server; write {session} in the username if your gateway takes a session name, and each tab keeps one address until you close it or press **New route**. **Backups** (one on each line) are used only when the one before stops answering, and each tab keeps the one it started with. Alt+; moves a tab to the next one. **New route** gives you a new one and leaves your tabs as they are. The button says **VPN on** once your own VPN is tested and works, or **VPN not working**. |
| **Page renderer** | None | Your own rendering service: its address and key. A ready-made one is in the `renderer` folder. A browser on that server opens the page and sends back the finished one. You are only signed in there with the ready-made one, and buttons made by scripts don't work. With the VPN on, only the ready-made one is used, and it goes through your server's gateway too. If a site's page comes back half finished, `RENDER_WAIT_FOR` on the ready-made one says what to wait for on that site. The key stays on this computer and isn't in backups. |
| **Use it for every page** | Off | On: every page goes through your page renderer. Off: only sites where you chose it with Tools, Fix this site. |
| **Interactive browser** | On | Shows up when you use the ready-made page renderer. A page that refuses to work inside another page runs in the renderer, and a tab shows it and takes your mouse and keyboard. Google sign-in and Gmail open in it by themselves, notices get an **Open in Interactive Browser** button, and Alt+. opens the page you're on. No sound. Closing the tab signs you out. |
| **Calls through a TURN server** | None | See [below](#calls-through-a-turn-server). |

### A page renderer of your own

**On your own computer (Windows).** Download this project, install Node.js 18 or newer and Python 3.10 or newer, and double-click `start-renderer.bat`. The first time takes a minute or two and about 150 MB. It uses Chrome or Edge, and shows the address and key to paste under **Page renderer**. Keep its window open while you use it. `start-renderer.sh` is the same for Mac and Linux. It can't run on a school Chromebook: use one on a host there.

**On a host.** Build the `renderer` folder, which has a `Dockerfile`, and set `RENDER_KEY`, `RENDER_PROXY` and `RENDER_PROXY_PASSWORD` as the Dockerfile says.

| Set on the renderer | At first | What it does |
| --- | --- | --- |
| `MAX_CONTEXTS` | 1 | How many ordinary pages it opens at once. One at a time stays under 512 MB of memory for most pages; very big ones can need more. |
| `RENDER_JS_MB` | 192 | Memory for the scripts of a page. With 1 GB or more, 400 helps big sites such as Gmail. |
| `MAX_STREAMS` | 2 | How many interactive tabs at once. 0 turns the interactive browser off. |
| `STREAM_IDLE` | 1200 | Seconds without a click or key until an interactive tab is closed. |

**The interactive browser** is the renderer's `/stream` address. SP finds it by itself from the page renderer's address, and it takes the same key.

- **Memory:** the host needs 1 GB or more. With less, set `MAX_STREAMS` to 0.
- **Google sign-in:** Google often refuses the addresses of hosts. Set `UPSTREAM_PROXY_URL` on your SP server (not on the renderer) to an address Google accepts, and all of the renderer's traffic goes through it. A renderer on your own computer uses your own address and doesn't need it. Google can still refuse, because it can tell that a program runs the browser.
- **Your passwords:** what you type in it passes through the computer it runs on. Only sign in with a renderer of your own.

### Bring a sign-in over

If you're signed in to a site in a normal tab, you can use that sign-in in Private mode too. Open the site, click the lock in the address bar, then **Import session (cookies or localStorage)**, and paste it there.

**The quick way:** drag **Copy Session** from that form to your bookmarks bar. If you can't drag it, click it: that copies its address, and you add a bookmark by hand with that as the URL. Then open the site in a normal browser tab where you're signed in, not inside Simple Proxy, click the bookmark there, and paste. It brings the cookies, localStorage and sessionStorage in one step. Cookies marked HttpOnly can't be copied that way: if you still have to sign in, paste the `Cookie` header too (F12, **Network**, a request to the site, **Request Headers**).

**By hand:** pick what you paste:

- **Cookies:** `name=value; name2=value2`. They last 30 days.
- **localStorage, as JSON:** many newer sites keep their sign-in there. In the normal tab, open the browser's console (F12) and run `JSON.stringify(localStorage)`, then paste what it shows. What the site had stored here already stays, unless it has the same name.

- It goes to that one address only, not to other sites. In a temporary tab it's gone when you close the tab.
- It works like a password: only paste your own, and never give yours to anyone. If someone tells you to copy it for them, they want your account.
- Some sites tie a sign-in to one browser or internet address. Those ask you to sign in again.

### Only some sites through your server's gateway

`UPSTREAM_PROXY_URL` on your server sends everything through your gateway. To send only some sites, set `UPSTREAM_PROXY_HOSTS` too, with commas between them: `youtube.com, google.com`. Each one includes its subdomains, and `youtube.com` includes the addresses its videos come from. The list counts while the VPN is off. With the VPN on and set to **My server's gateway**, every site goes through it. Video uses up a gateway with a monthly limit quickly.

### One address for everything: gateway, adapter and renderer

Many gateways give out a new address for every connection, unless the username has a session in it. Some sites sign you out when the address changes in the middle of a visit. With these set, your pages, the adapter and the page renderer all leave by the same address until you start a new session:

| Set on | Setting | Value |
| --- | --- | --- |
| Your SP server (Railway) | `UPSTREAM_PROXY_URL` | `http://host:port` or `socks5://host:port`, from your gateway |
| Your SP server | `PROXY_AUTH_USER`, `PROXY_AUTH_PASS` | The gateway's username and password. If the gateway wants the session in the middle of the username, write `{session}` there. |
| Your SP server | `PROXY_APPEND_SESSION_ID` | `true`: each browsing session gets its own id in the username, so it keeps one address. Only for gateways that take one. With a fixed address, or a gateway that refuses changed usernames, use `false`. |
| Your SP server | `ADAPTER_URL`, `ADAPTER_KEY`, `ADAPTER_HOSTS` | Only if you run the adapter: where it is, its key, and the sites that go through it (`api.example.com, example.net`, or `*`). |
| Your SP server | `ADAPTER_FALLBACK_STATUSES` | Optional, and off when it isn't set: a comma-separated list of HTTP status codes, like `502,503,504`. When a site answers with one of them, that request is made once more through the adapter. Needs `ADAPTER_URL` and `ADAPTER_KEY`, but not `ADAPTER_HOSTS`. |
| The adapter | `ADAPTER_KEY`, and the same `UPSTREAM_PROXY_URL`, `PROXY_AUTH_USER`, `PROXY_AUTH_PASS` and `PROXY_APPEND_SESSION_ID` | It has to match your SP server, or it refuses to go out. |
| The adapter | `ADAPTER_MAX_SESSIONS` | Optional, `32` if it isn't set: how many sets of open connections it keeps. Each browsing session has one of its own for each site it uses, and they are never shared. |
| The renderer | `RENDER_PROXY`, `RENDER_PROXY_PASSWORD` | Your SP server's address and password. The renderer has no gateway setting of its own: pages and interactive tabs go through your SP server, which sends them on through the gateway. |

- Turn the VPN on and set it to **My server's gateway**: then every site goes through it. With the VPN off, only the sites in `UPSTREAM_PROXY_HOSTS` do.
- **On Railway,** put the adapter in the same project as your SP server and set `ADAPTER_URL` to its private address: `http://<service>.railway.internal:<PORT>`, for example `http://adapter.railway.internal:8765`. Write `http`, not `https`, and always the port (the adapter's `PORT`). What the two send each other then stays inside Railway and doesn't count as [network egress](https://docs.railway.com/pricing/cost-control#use-private-networking). What the adapter gets from websites still counts as usual.
- **`ADAPTER_FALLBACK_STATUSES`** takes any code from `400` to `599`; anything else is left out, and the server's log says so. `502,503,504` are for a site that isn't working. `406`, `415` and `421` are for one that couldn't agree with your server on a format or a connection, which the adapter's HTTP/2 can help with. List only codes you need: each one means a second request to the site, and with `429` (too many requests) that can make it worse. The adapter's answer is used if its status is below 400; otherwise, or when the adapter is down, you get the site's own answer. Only requests that just get something (GET and HEAD) are made again through the adapter, never a form you send. It works in Full mode, and in Private mode when your server opens the sites. It does nothing for sites in `ADAPTER_HOSTS` (they use the adapter already), or when the answer is a robot check.
- **`ADAPTER_MAX_SESSIONS`:** when the limit is reached, the idle set that was used longest ago is closed to make room. One that is loading something is never closed, so for a moment there can be more. In a test on Windows the adapter used about 55 MB to start with and about 1 MB more for each set: 70 MB with `16`, 85 MB with `32`, and 146 MB with 100 loading at the same moment. Too low a number makes pages slower, because a page with parts from many sites has to connect again and again.
- **IPv6 on Railway:** open your SP service, **Settings**, **Networking**, turn on **Enable Outbound IPv6** and apply the change. Your server finds out by itself whether IPv6 works and then uses it first, with IPv4 for sites that don't have it or don't answer. Hosts without it stay on IPv4. It can help with sites that limit an address many people share, but some sites trust a server's IPv6 address less: if you get more robot checks, turn it off again there, or set `IPV6` to `off` on your server. To see which it is, open `/__proxy/health` on your server and look at the answer's headers: `x-ipv6` says `on` or `off`.
- The adapter speaks HTTP/2 and today's TLS as itself. It doesn't pose as Chrome, so a site that only lets real browsers in can still refuse it.

### Your own server on Oracle Cloud

`docker-compose.oracle.yml` runs your SP server, the adapter and Caddy together on one Ubuntu server. Caddy takes care of https, certificate included. Oracle's Always Free servers are enough for it.

**1. Make the server and open its ports.** In Oracle Cloud, create an instance with Ubuntu and a public IP address. In its network's security list, add two ingress rules from `0.0.0.0/0`: TCP port `80` and TCP port `443`. Connect to it with SSH.

**2. Get Docker and the files, and write down your settings.**

```bash
curl -fsSL https://get.docker.com | sudo sh
git clone https://github.com/pratheek3567/Simple-Proxy.git && cd Simple-Proxy
IP=$(curl -4 -s https://checkip.amazonaws.com)
(umask 077; printf "SITE_ADDRESS=%s.sslip.io\nADAPTER_KEY=%s\nPROXY_PASSWORD=''\nADMIN_PASSWORD=''\n" "${IP//./-}" "$(openssl rand -hex 32)" > .env)
nano .env
```

In `.env`, type your passwords between the single quotes. Use the same `PROXY_PASSWORD` as on your other servers, because your copies of the file know only that one. `SITE_ADDRESS` is filled in with a free name that leads to your server's IP address. If you have a name of your own, point it at the server and write it there instead.

**3. Start it.**

```bash
sudo docker compose -f docker-compose.oracle.yml up -d --build
```

After a minute or two, open `https://` and your `SITE_ADDRESS`. To use the server in Simple Proxy, put that address in Settings, Technical.

- **If it doesn't open:** `sudo docker compose -f docker-compose.oracle.yml logs caddy` says why. Mostly it's a port that isn't open in the security list, or something else on the server that already uses port 80 or 443. Stop that first.
- **A server with 1 GB of memory** needs some swap before step 3, or the build can run out: `sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile && echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab`
- **New versions** don't come by themselves: `git pull`, then step 3 again. Your settings, suggestions and certificate stay.
- Only Caddy can be reached from outside. `ADAPTER_FALLBACK_STATUSES` is set to `403,406`, so a page that a site refuses with one of these is asked for once more through the adapter. A site that only lets real browsers in can still refuse it.

### Calls through a TURN server

Optional, for Private mode. WebRTC is what live video, calls and some games use. With a TURN server of your own, sites see that server's address and not yours. Everything goes through it, or nothing does.

1. Put its address (it starts with `turns:`, port 443), username and password under Settings, Technical, **Calls through a TURN server**, and press **Test it**.
2. Turn off **Block WebRTC** in Privacy and data. Reload open pages.

The browser never gives pages in Private mode your microphone or camera, so you can watch, listen and play, but not talk. Full mode doesn't use the TURN server: sites there may see your real address while Block WebRTC is off.

You need a server of your own with [coturn](https://github.com/coturn/coturn), a domain name for it and a certificate. Free app hosts can't run it. Its settings (`turnserver.conf`):

```
tls-listening-port=443
no-udp
no-dtls
cert=/etc/letsencrypt/live/turn.example.com/fullchain.pem
pkey=/etc/letsencrypt/live/turn.example.com/privkey.pem
realm=turn.example.com
lt-cred-mech
user=yourname:a-long-password
min-port=49152
max-port=65535
no-multicast-peers
denied-peer-ip=10.0.0.0-10.255.255.255
denied-peer-ip=172.16.0.0-172.31.255.255
denied-peer-ip=192.168.0.0-192.168.255.255
```

`no-udp` is about the way from you to the server, which is then only TCP on port 443. Between the server and the other side it still uses UDP, so open TCP 443 and UDP 49152 to 65535 in its firewall. Behind a private address, as at most cloud hosts, add `external-ip=` with the server's public address.

### How pages are fetched

| Choice | What it does |
| --- | --- |
| **Wisp (chosen)** | One steady connection for everything. The fastest and best tested. |
| **Hybrid** | Pictures and videos can come from extra servers. Experimental. |
| **Bare v3 only** | No steady connection at all. Live chats and online games don't work. |
| **Several relays at once (off)** | Spreads the work over ten public relays. A page with a form, a password box or a robot check keeps its whole tab at one relay for 10 minutes. |
| **Keep the same address (off)** | Sites see one address while you use Simple Proxy and for 10 minutes, 30 minutes, 1 hour or 4 hours after. Helps with sites that keep signing you out. It only changes sooner if the server stops working. |

Servers is the list those two experimental choices use. You can add your own, import a list, or test them again.

### How much at once

| Setting | At first | With Lighter mode | What it does |
| --- | --- | --- | --- |
| **Requests** | 100 | 40 | How many files load at the same time. Lower is gentler on a weak Chromebook. |
| **Requests of tabs in the background** | 16 | 4 | The same, for tabs you aren't looking at. |
| **Idle connections kept open** | 40 | 12 | Makes the next click on the same site quicker. |
| **Threads for scripts** | Automatic | 1 | How many processor parts prepare a site's code. |
| **Load pictures ahead** | On | Off | Loads pictures further down before you scroll to them. Off saves data. |

Turning on Lighter mode sets all five for you. Back to normal undoes your own changes.

### Transport

| Choice | What it does |
| --- | --- |
| **Epoxy (chosen)** | How the app makes its secure connection to a site. The faster one. A page it's refused for (403, or the connection is cut) is tried once more with OpenSSL. If that opens it, the site starts with OpenSSL the next time. |
| **OpenSSL** | A second way of doing the same. |
| **Work on a thread of its own (on)** | Downloads don't make the page stutter. |

[Back to the top](#proxy-settings)

## 6. Scramjet or Ultraviolet

| Choice | What it does |
| --- | --- |
| **Off (chosen)** | Uses the mode from General. |
| **Scramjet** | Another engine that your server provides. |
| **Ultraviolet** | An older one of the same kind. |

Both are less tested and use your server's monthly limit. Set it back to Off afterwards.

[Back to the top](#proxy-settings)

## 7. Suggestions

A box to write to the owner about an idea or a site that doesn't work. Never put a password or personal details in it.

[Back to the top](#proxy-settings)

## 8. What's new

What was added to Simple Proxy, newest first. The home screen says it once when there is something new.

[Back to the top](#proxy-settings)

## 9. About

Shows which version you have and who made the parts inside. Check for updates gets the newest version: worth pressing once a month on the Chromebook, because a file you copied there doesn't replace itself.

[Back to the top](#proxy-settings)

## When something goes wrong

| Problem | Try this, in this order |
| --- | --- |
| **One site doesn't work** | 1. Wait: SP tries other settings by itself. 2. Reload. 3. Tools → Fix this site. 4. Look it up in the "Does it work?" list (Alt+Y). |
| **Everything is slow** | 1. Turn on Lighter mode. 2. Close other Chrome tabs. 3. Settings → Privacy and data → Saved copies of files → Delete. |
| **A pop-up or banner is in the way** | Tools → Hide parts, then click it. |
| **I'm signed out every day** | Check that Keep sites' data is on. If it is, the school may be erasing the Chromebook when you sign out. |
| **The app itself looks broken** | 1. Close it and open it again. 2. Save backup. 3. Full reset. |

[Back to the top](#proxy-settings)

## What the settings can't do

- None of these settings change the school's rules or turn off what the school set up on a Chromebook. The school can still manage and check a Chromebook it owns.
- Don't use your bank or other important accounts through it on a school computer.
- On a shared Chromebook, "Forget all" and "Keep sites' data: off" remove what the app saved, not Chrome's own history.

[Back to the top](#proxy-settings)

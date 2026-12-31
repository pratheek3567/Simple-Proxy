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
| **Reopen my tabs** | On | Your tabs come back next time. |
| **Ephemeral session mode** | Off | Cookies, logins, sites' data, game saves, history and tabs stay in memory only, and are gone when you close or reload the page. What you saved before isn't touched, and comes back when you turn it off. Settings, bookmarks and notes are kept. Private mode only. |
| **Lighter mode** | Off | Unloads tabs you leave (they come back at the same place), loads fewer things at once, makes silent videos wait until you press play, and turns off the app's animations. |
| **Keep background tabs loaded** | On | Going back to a tab is instant, but every open tab uses memory. |
| **Hidden parts of sites** | Empty | The list of things you hid with Tools → Hide parts. Remove one here to see it again. |
| **Fix sites by itself** | On | When a site doesn't open, SP tries other Private mode settings (likeliest fix first) until it does. If only a part doesn't work, like a picture, a video or a chat, SP gets that part another way. Only for that site. If nothing works, a pop-up says why. |
| **Graphics fingerprint protection** | On | Sites can recognize your computer by how it draws, its sound, graphics card, processor and memory. On: they get common answers, and drawings that differ invisibly on each site and each time you open SP. Turn it off if a game looks wrong or runs slowly, then reload the page. |
| **Say when a page is stuck** | On | A page that keeps loading, stays on a robot check, or has a part that only runs on its own site gets a small notice at the top. **Open in normal tab** opens the real site, without Simple Proxy. **Switch route** opens it through another connection. On a robot check there are also **Try page renderer** (if you set one in Technical), **Try Scramjet** and **Try Ultraviolet** (not while the VPN is on). They usually don't get past a robot check, so the normal tab comes first. **Google sign-in:** Google doesn't allow it here, so its window doesn't open. The notice says to use your email and password on the site, and has a button to open the site in a normal tab if you still need to set a password. **YouTube:** when a video doesn't play, the notice has Switch route and Switch transport. |
| **Fixed sites** | Empty | Sites where SP or Tools → Fix this site found a better way to load them. Click one to undo it. |
| **Ad blocking paused on** | Empty | Sites where you paused ad blocking. |

[Back to the top](#proxy-settings)

## 2. Privacy and data

### Privacy

| Setting | At first | What it does |
| --- | --- | --- |
| **Block WebRTC** | On | WebRTC is for video calls and some multiplayer games. It connects straight from your computer, so a site could see your real internet address. |
| **Separate cookies for each site** | On | A company with a piece on many sites gets different cookies on each one, so it can't connect them. If a sign-in box or comments inside a site stop working: right-click the tab and pause ad blocking there. |
| **Isolate tab storage** | Off | On: each new tab starts signed out, with its own cookies and site data, so sites can't connect your tabs. A tab that a page opens shares with that page, so sign-in windows work. Its logins are gone when you close it or SP, and those tabs don't use saved files or work without internet. Off: your tabs share logins. Private mode only. |
| **Clean links** | On | Takes out the codes in links that tell a site where you came from, like fbclid and utm_source. |
| **Ask sites not to sell your data** | On | Sends every site the Global Privacy Control signal. Some have to follow it by law, others ignore it. |
| **Hide browser fingerprint** | Off | On: sites also get common answers for your screen size, connection and battery. Drawings, sound and graphics card have their own switch in General. Some sites may ask more often if you're a robot. Your time zone, language and fonts still show. |
| **Sec-Fetch and Referer headers** | On | Tells a site which page you came from, as every browser does. |
| **What other sites learn** | Normal | Normal: nothing about where you came from when you go to another site, and only the site's name for videos and pictures inside a page. Nothing at all: some videos and pictures won't load. |
| **Only your main language** | On | Sites see just your first language, not the whole list. |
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
| **Sync between computers** | Off | Keeps bookmarks, home screen, notes and settings the same everywhere. Not logins, history or tabs. |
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
| **Switch route** | Alt+; | **Switch transport** | Alt+' | | |
| **Back to the page** | Alt+P | **Mute the tab** | Alt+M | **Hide screen** | Alt+B |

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
| **Server** | Fastest (automatic) | Which of your own servers is used. |
| **Private-mode relay** | Your server's | The connection Private mode goes through. |
| **Backup relay** | On | Uses a public one when your server is asleep or down. |
| **VPN** | Off | Set from the VPN button in the toolbar, or Settings, Technical. Sites see an address in another place. Takes a SOCKS5 or HTTP server, or **My server's gateway** if you set one on your own server; write {session} in the username if your gateway takes a session name, and each tab keeps one address until you close it or press **New route**. **Backups** (one on each line) are used only when the one before stops answering, and each tab keeps the one it started with. Alt+; moves a tab to the next one. **New route** gives you a new one and leaves your tabs as they are. The button says **VPN on** once your own VPN is tested and works, or **VPN not working**. |
| **Page renderer** | None | Your own rendering service: its address and key. A ready-made one is in the `renderer` folder. A browser on that server opens the page and sends back the finished one. You are only signed in there with the ready-made one, and buttons made by scripts don't work. With the VPN on, only the ready-made one is used, and it goes through your server's gateway too. If a site's page comes back half finished, `RENDER_WAIT_FOR` on the ready-made one says what to wait for on that site. The key stays on this computer and isn't in backups. |
| **Use it for every page** | Off | On: every page goes through your page renderer. Off: only sites where you chose it with Tools, Fix this site. |

### How pages are fetched

| Choice | What it does |
| --- | --- |
| **Wisp (chosen)** | One steady connection for everything. The fastest and best tested. |
| **Hybrid** | Pictures and videos can come from extra servers. Experimental. |
| **Bare v3 only** | No steady connection at all. Live chats and online games don't work. |
| **Several relays at once (off)** | Spreads the work over ten public relays. |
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
| **Epoxy (chosen)** | How the app makes its secure connection to a site. The faster one. |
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

  /* ------------------------------------------------- the help chat */
  // Answers questions about the settings, the games and Simple Proxy itself, on this computer, and does things when
  // asked to (src/help-more.js). Questions about other things are looked up on Wikipedia, unless that's turned off.
  // A topic: [name, other words for it (phrases with commas), its setting's id or '', what it is, { more }].
  // more: how, where, why, fix, safe, off, can (each a ready answer), key (a shortcut's action), go (what "Show me" opens).
  var HELP = [
    ['Dark websites', 'dark mode, dark theme, night mode, dark, black background, white pages, websites dark', 'darkToggle', 'It makes bright websites dark. Sites that are dark already stay as they are.', { key: 'dark' }],
    ['Skin', 'theme, color, colour, colors, appearance, look, background, light mode, customize, skins, home screen looks, change the look, change how it looks', '#skins', 'The skin is the color of Simple Proxy itself. Websites keep their own colors.', { how: 'Go to Settings \u2192 General, and click a color under Look.' }],
    ['Letters', 'font, typeface, text style, fonts, letter', 'lettersPick', 'It changes how the words of Simple Proxy look. Websites keep their own letters.', {}],
    ['Christmas and snow', 'snow, christmas, snowflakes, winter, christmas lights, decorations, holiday, xmas, snowing', 'snowPick', 'Snow, hills and lights on the home screen, in Settings and on the games page. You can pick In December, Always or Off.', {}],
    ['Search engine', 'search engine, google search, default search, bing, duckduckgo, brave, startpage, yahoo, engine, search with', 'engine', 'It\u2019s what gets used when you type words instead of an address.', { how: 'Click the small button at the left of the address bar and pick one. It\u2019s also in Settings \u2192 General, under Search.', fix: 'If a search engine shows a robot check, Simple Proxy moves to the next one by itself. You can also pick another with the small button at the left of the address bar. DuckDuckGo and Brave usually give the fewest checks.' }],
    ['Block ads and trackers', 'ad blocker, adblock, adblocker, ads, ad, trackers, block ads, popups, advertisements, adverts', 'adToggle', 'It stops ads and the companies that follow you, so pages also load faster. It works in Private mode.', { off: 'Ads come back, and pages can load slower.', fix: 'If a site says to turn off your ad blocker, or a button is missing, right-click its tab and pause ad blocking there. Everywhere else it stays on.' }],
    ['Bookmarks bar', 'bookmark bar, bookmarks bar, favorites bar, bookmarks row', 'bmBarToggle', 'It shows your bookmarks in a row under the address bar.', {}],
    ['Bookmarks', 'bookmark, favorite, favorites, save a site, star, save page, save a website, saved sites', '', 'Bookmarks keep sites you want to open again. They\u2019re on the home screen, and in the bookmarks bar if you turn that on.', { fix: 'They\u2019re on the home screen ({home}). To see them above every page, turn on Bookmarks bar in Settings \u2192 General.', how: 'Open the site and click the star in the toolbar. Click it again to take the bookmark away.', where: 'They\u2019re on the home screen.' }],
    ['History', 'browsing history, clear history, delete history, sites i visited, visited, recent', '', 'The last 2,000 sites you opened are on the home screen. They stay in this browser only.', { how: 'Go Home and press Clear history to delete it. To leave none at all, use a temporary tab, or turn on Ephemeral session mode.', where: 'It\u2019s on the home screen.', key: 'home' }],
    ['Right-click menu', 'right click, context menu, rightclick, menu', 'menuToggle', 'It lets you open, copy, save, search or translate what you right-click. Shift + right-click opens your browser\u2019s own menu.', {}],
    ['Spell check', 'spelling, spellcheck, autocorrect, misspelled, typos, red underline', 'spellToggle', 'It underlines misspelled words while you type. Shift + right-click a word to see suggestions.', {}],
    ['Translate', 'translation, language, translate page, another language, spanish, english', 'trSet', 'It turns a page into your language. The words of the page go to Google Translate.', { key: 'translate', how: 'Press {translate}, or right-click the page and pick Translate. Press it again to see the original.', then: 'After that, press {translate} on a page to translate it.' }],
    ['Reopen my tabs', 'restore tabs, keep tabs, remember tabs, tabs next time, save tabs, startup, reopen', 'keepTabsToggle', 'The tabs you had open come back the next time you open Simple Proxy.', {}],
    ['Auto-lock', 'auto lock, autolock, lock, lock screen, lock after inactivity, inactivity, lock simple proxy, ask for password, idle', 'idleSel', 'It asks for your password when nobody used the mouse or keyboard for 5, 15 or 30 minutes. Your tabs stay open behind it.', { key: 'lock', how: 'Pick a time next to Auto-lock after inactivity in Settings \u2192 General. {lock} locks right away.', fix: 'It needs a password of your own. A copy without a password can\u2019t be locked.' }],
    ['Site tweaks', 'site tweaks, tweaks, custom css, css, userscript, userscripts, user script, own javascript, tampermonkey, stylus', 'tweakOpen', 'They\u2019re your own CSS or JavaScript for a site. Each one has its own switch.', { key: 'tweaks', how: 'Press {tweaks}, type the site, paste your CSS or JavaScript and press Save. Then reload the page. It works in Private mode.', safe: 'Only paste JavaScript you trust. It can see what you type on that site.' }],
    ['Feeds', 'rss, atom, feed, feeds, rss feed, news feed, feed reader, headlines', 'feedToggle', 'The address of an RSS or Atom feed opens as a list of headlines. Feeds you add show their newest on the home screen.', { key: 'feeds', how: 'Press {feeds} and then Add, and paste the address of a feed or of a site that has one.' }],
    ['Ephemeral session mode', 'ephemeral, incognito, leave no trace, memory only, forget everything, private browsing, temporary session', 'ephToggle', 'While it\u2019s on, logins, history, tabs and game saves are only kept in memory. They\u2019re gone when you close or reload. Bookmarks, notes and settings stay.', { off: 'What you had saved before comes back.', ask: 1 }],
    ['Lighter mode', 'slow computer, lag, laggy, slow, faster, speed up, performance, low memory, battery, ram, freezing, lighter', 'lightToggle', 'It\u2019s for Chromebooks and slow computers. Tabs you leave are put away after a few seconds, less loads at once, and the app\u2019s own animations are off.', { fixOn: 'Lighter mode is on already. Close tabs you don\u2019t need, and if only one site is slow, press {route} to try another connection for it.', howOn: 'Lighter mode is on already. Close tabs you don\u2019t need and leave the ad blocker on. If only one site is slow, press {route} for another connection.', fix: 'Turn on Lighter mode and close tabs you don\u2019t need. If only one site is slow, press {route} to try another connection for it.', how: 'To make things faster, turn on Lighter mode in Settings \u2192 General, close tabs you don\u2019t need, and leave the ad blocker on.' }],
    ['Keep background tabs loaded', 'background tabs, tabs reload, tab unloaded, tabs refresh, reloads when i come back, keep loaded', 'tabCacheToggle', 'Going back to a tab is instant. When it\u2019s off, a tab you leave is put away after a few seconds to save memory.', { fix: 'Turn on Keep background tabs loaded in Settings \u2192 General.', fixOn: 'Keep background tabs loaded is on already. Check that Lighter mode is off, because that puts tabs away too. A pinned tab always stays loaded: right-click it and pin it.' }],
    ['Fix sites by itself', 'automatic fixing, auto fix, fix automatically, automatic repair', 'autoFixToggle', 'When a site doesn\u2019t open, or something on it doesn\u2019t work, Simple Proxy tries other ways by itself. That\u2019s only for that site. Your settings stay the same.', {}],
    ['A site that doesn\u2019t work', 'site not working, this site, this page, website not working, site broken, page broken, wont load, not loading, doesnt load, blank page, white screen, site wont open, page wont open, cant open, error page, stuck loading, keeps loading, fix this site, page stuck, website broken, site down', '', 'Tools \u2192 Fix this site tries other ways to open a page that doesn\u2019t work.', { gen: 1, fix: 'Try these in order: reload the page, press {route} for another connection, then press {engine} for another way of loading. If it still doesn\u2019t work, use Tools \u2192 Fix this site, or switch to Full mode in Settings \u2192 General.', how: 'Reload first. Then press {route} for another connection, or use Tools \u2192 Fix this site.' }],
    ['Switch route', 'route, another connection, change connection, new route, different connection', '', 'It opens the site through another connection. Use it when a page is stuck or a site blocks you.', { key: 'route', how: 'Press {route} while the site is open. It works in Private mode.' }],
    ['Switch transport', 'transport, epoxy, openssl', '', 'It loads the site in another way: with Epoxy instead of OpenSSL, or the other way around. It can help when a page is stuck.', { key: 'engine', how: 'Press {engine} while the site is open. It works in Private mode.' }],
    ['Graphics fingerprint protection', 'graphics fingerprint, canvas, webgl, graphics protection, gpu', 'gfxToggle', 'Sites can recognize a computer by how it draws and sounds. This gives them common answers, so they can\u2019t.', { fix: 'Turn it off if a game looks wrong or runs slowly.', off: 'Sites can recognize this computer more easily.' }],
    ['Spotify songs from YouTube', 'spotify, spotify music, spotify songs, songs, play spotify, listen to music', 'songToggle', 'Spotify\u2019s own music can\u2019t play in Private mode. With this on, its play buttons find the song on YouTube and play it from there.', { noun: /spotify/, key: 'song', fixOn: 'Spotify songs from YouTube is on already, so reload Spotify and press play again. If a song still doesn\u2019t start, press {route} for another connection.', fix: 'Turn on Spotify songs from YouTube. Spotify\u2019s own music can\u2019t play in Private mode, so the song plays from YouTube instead.', how: 'Open Spotify in Private mode and press play on a song. {song} plays or pauses it.', can: 'Yes, with a trick. Spotify\u2019s own music can\u2019t play in Private mode, so its play buttons find the song on YouTube and play it from there.' }],
    ['Mini-player', 'mini player, miniplayer, pip, picture in picture, small window, floating video, keep the video playing', '', 'It keeps a YouTube video playing in a small window while you use other tabs.', { key: 'mini', how: 'Open a video on YouTube in Private mode and press Mini-player (PiP) under it, or {mini}. Drag its top to move it and a corner to resize it.' }],
    ['Site warnings and tips', 'bank, banking, my bank, bank account, paypal, exam, test site, warning, tips, bank warning, payment', 'tipsToggle', 'It warns you once when you open a bank, payment or exam site. Signing in there through a proxy can lock your account or flag your exam.', { safe: 'Use your normal browser for banks, payments and exams. Signing in there through a proxy can lock your account or flag your exam.', can: 'They may open, but use your normal browser for banks, payments and exams. Signing in through a proxy can lock your account or flag your exam.' }],
    ['Say when a page is stuck', 'stuck notice, notice at the top, stuck message, page is stuck notice', 'stallToggle', 'A page that keeps loading or stays on a robot check gets a small notice at the top, with other ways to open it.', {}],
    ['Block WebRTC', 'webrtc, video call, video calls, voice chat, voice call, calls, microphone, camera, real ip, ip leak', 'rtcToggle', 'WebRTC connects straight from your computer, so a site could see your real address. Blocking it stops that.', { off: 'Calls and some games work, but a site could see your real address.', fix: 'Video calls and some multiplayer games need WebRTC. Turn Block WebRTC off for them, and back on afterwards. While it\u2019s off, a site could see your real address.', how: 'Video calls need WebRTC. Turn off Block WebRTC in Settings \u2192 Privacy and data, and turn it back on after the call. While it\u2019s off, a site could see your real address.' }],
    ['Separate cookies for each site', 'third party cookies, separate cookies, tracking cookies, cookies between sites', 'apartToggle', 'Companies with a piece on many sites get different cookies on each one, so they can\u2019t follow you between them.', { fix: 'If a sign-in box or comments inside a site stop working, right-click the tab and pause ad blocking there.' }],
    ['Isolate tab storage', 'isolate, separate tabs, two accounts, 2 accounts, second account, multiple accounts, different accounts, accounts on the same site, tabs share login, each tab signed out', 'isoToggle', 'Each new tab starts signed out, with its own cookies. That also lets you use two accounts on one site at the same time.', { off: 'Tabs share their logins again.', ask: 1, how: 'Turn on Isolate tab storage in Settings \u2192 Privacy and data. Then each new tab can be signed in to a different account.' }],
    ['Clean links', 'tracking links, utm, fbclid, clean urls, link tracking', 'cleanToggle', 'It takes out the codes in links that tell a site where you came from.', {}],
    ['Ask sites not to sell your data', 'global privacy control, sell my data, gpc, do not sell, sell data', 'gpcToggle', 'It tells every site not to sell your data. Some have to follow it by law. Others ignore it.', {}],
    ['Hide browser fingerprint', 'fingerprint, fingerprinting, browser fingerprint, recognize my computer', 'maskToggle', 'Sites get common answers for your screen size, battery and browser version, so it\u2019s harder to recognize your computer.', { off: 'Sites can recognize this computer more easily.', fix: 'If sites keep asking whether you\u2019re a robot, try turning it off.' }],
    ['Sec-Fetch and Referer headers', 'sec fetch, referer, referrer headers, sec-fetch', 'fromToggle', 'It tells a site what kind of request it gets and which page it came from, like a browser does. Many logins check this.', { off: 'Some sites stop working.' }],
    ['What other sites learn', 'referrer, where i came from, which site i came from', 'refPick', 'It decides whether a site can see which site you came from.', {}],
    ['Only your main language', 'languages, list of languages, main language', 'langToggle', 'Sites see only your first language and not the whole list, so they can\u2019t recognize you by it.', {}],
    ['Site icons', 'icons, favicon, favicons, little pictures, tab icons', 'iconsToggle', 'These are the little pictures on tabs and site buttons. When it\u2019s off you see letters instead.', {}],
    ['Browser that sites see', 'user agent, useragent, pretend phone, mobile version, mobile site, phone version', 'uaPick', 'It\u2019s the browser name that sites get. Pick a phone to see the mobile version of a site.', { how: 'Go to Settings \u2192 Privacy and data, and pick a phone next to Browser that sites see. Then reload the site.' }],
    ['Connection log', 'log, console log, requests log', 'logToggle', 'It writes every request to your browser\u2019s console (F12). It\u2019s for finding out why something doesn\u2019t load.', {}],
    ['Keep sites\u2019 data', 'stay signed in, stay logged in, remember login, logged out, signed out, logs me out, signs me out, keep logins, keep data, save logins', 'keepDataToggle', 'Logins, settings and game saves of sites stay on this computer for next time.', { fixOn: 'Keep sites\u2019 data is on already, so the site itself is signing you out. Many do that when your address changes. Set Keep the same address in Settings \u2192 Technical, and don\u2019t use Isolate tab storage or Ephemeral session mode.', fix: 'Turn on Keep sites\u2019 data in Settings \u2192 Privacy and data. If a site still signs you out, set Keep the same address in Settings \u2192 Technical. Some sites sign you out when your address changes.', off: 'Logins and game saves are gone when you close Simple Proxy.' }],
    ['Service workers', 'service worker, serviceworker', 'swToggle', 'It\u2019s a part some sites run in the background to open faster. Here it only runs while its page is open.', {}],
    ['Saved copies of files', 'cache, cached files, clear cache, delete cache, saved files, storage', 'copiesToggle', 'Pictures, scripts and styles of sites are kept, so their pages open faster the next time.', { how: 'To clear the cache, go to Settings \u2192 Privacy and data and press Delete next to Saved copies of files.' }],
    ['Works without internet', 'offline, no internet, no wifi, without internet, without wifi, wifi, airplane', 'offToggle', 'Pages and games you opened are kept on this computer, and open again with no internet. Online games, videos and sign-in pages don\u2019t.', { can: 'Yes, for pages and games you opened before. Online games, videos and sign-in pages need the internet.', how: 'Leave Works without internet on and open the page once while you\u2019re online. After that it opens without internet too.' }],
    ['Forget all', 'delete cookies, clear cookies, cookies, cookie, sign out everywhere, log out of everything, forget one site, forget a site, one site only, delete one site, delete my data, clear data, erase data, wipe', 'forgetData', 'It signs you out of every site and removes what they saved.', { how: 'Go to Settings \u2192 Privacy and data and press Forget all. For one site only, click the lock in the address bar.' }],
    ['PDF viewer', 'pdf, pdfs, open pdf, document', 'pdfToggle', 'PDFs open inside Simple Proxy, with pages, zoom, search and printing.', {}],
    ['Picture viewer', 'pictures, images, zoom picture, image viewer, photo', 'picsToggle', 'Zoom with the wheel and drag to move a picture.', {}],
    ['Long videos in pieces', 'video loading, videos slow, buffering, long videos, jump ahead', 'piecesToggle', 'Videos and songs start sooner, and you can jump ahead without loading everything before it.', { fix: 'Leave Long videos in pieces on, and pick a lower quality in the video\u2019s own menu. If it still stops, press {route} for another connection.' }],
    ['Text from pictures', 'ocr, read text, text from image, copy text from picture, scan, text in a picture', 'ocrToggle', 'It reads the words in a screenshot, a photo or a scan. That happens on your computer. The picture isn\u2019t sent anywhere.', { key: 'ocr', how: 'Press {ocr} and pick or paste a picture. The words come out as text that you can copy.' }],
    ['Backup', 'back up, backup settings, save settings, export, import, restore, move to another computer, transfer settings, new computer', 'backupSave', 'It saves your bookmarks, history, open tabs and settings to a file. Your password isn\u2019t in it.', { how: 'Go to Settings \u2192 Files and backup and press Save backup. On the other computer, press Restore there and pick the file.' }],
    ['Logins in the backup', 'logins backup, backup logins, cookies in backup', 'backupLogins', 'The backup then also keeps you signed in to sites. Anyone who gets that file could use your accounts, so keep it to yourself.', {}],
    ['Game saves in the backup', 'game progress, save game, game saves, move game progress, keep my progress, progress is gone, lost my progress', 'backupSaves', 'The backup then also holds your progress in games.', { fix: 'Progress is kept in this browser, so it\u2019s gone in another browser, or if Keep sites\u2019 data was off. Turn that on in Settings \u2192 Privacy and data. To bring it along, use Game saves in the backup.', how: 'Turn on Game saves in the backup in Settings \u2192 Files and backup, then press Save backup.' }],
    ['Sync between computers', 'sync, sync code, same on every computer, two computers, both computers, other devices', 'syncStart', 'Your bookmarks, home screen, notes and settings are the same on every computer with your sync code. History and tabs aren\u2019t synced, and logins only if you turn that on.', { how: 'Go to Settings \u2192 Files and backup and turn on Sync between computers. Then type the code it shows on your other computer. Keep the code to yourself.' }],
    ['Logins as well', 'sync logins, sync my logins, logins on other computers, same logins, stay signed in on other computers', 'syncLogins', 'With Sync on, this also brings your site logins to your other computers. They\u2019re locked with your sync code first.', { how: 'Turn on Sync in Settings \u2192 Files and backup, then Logins as well. Do that on each computer.', safe: 'Don\u2019t use it on a shared computer. Anyone with your sync code could use your accounts.', fix: 'Some sites notice the other computer and ask you to sign in again. A site that\u2019s open in a tab gets its login after you close it.' }],
    ['Full reset', 'reset everything, factory reset, start over, reset all, reset settings, reset simple proxy', '', 'It puts everything back the way it was the first time you opened Simple Proxy.', { how: 'Go to Settings \u2192 Files and backup and press Full reset. It deletes your bookmarks, history and logins here, so save a backup first.', where: 'It\u2019s in Settings \u2192 Files and backup, at the bottom.', go: 'files' }],
    ['Keyboard shortcuts', 'shortcuts, shortcut, hotkeys, hotkey, keybinds, keys, change shortcut, all shortcuts, keybind, key', 'keysToggle', 'They\u2019re the Alt keys that work everywhere in Simple Proxy, also on open pages and in games.', { how: 'Go to Settings \u2192 Keyboard shortcuts, click a shortcut, and press the new key.', where: 'They\u2019re all listed in Settings \u2192 Keyboard shortcuts.', fix: 'Check that Shortcuts on is turned on in Settings \u2192 Keyboard shortcuts. If a game uses the same key, give the shortcut another one there.' }],
    ['Hide screen', 'panic key, hide, blackout, black screen, boss key, hide my screen, panic button', '#hideSlot', 'It turns the window black at once. Press the key again to come back. It can also jump to a website you choose.', { key: 'hide', how: 'Press {hide}. Press it again to come back. You can change what it does in Settings \u2192 Keyboard shortcuts.' }],
    ['Game while pages load', 'game while loading, loading game, play while you wait, apple game button', 'gameToggle', 'It shows a button to play Apple Catcher while a page is loading.', {}],
    ['Close the game when the page is ready', 'close the game automatically, game closes', 'gameAutoToggle', 'It goes straight to your page once it has loaded. When it\u2019s off, the game stays until you close it.', {}],
    ['Server', 'servers, railway, render, oracle, spare server, main server, backup server, change server, server down, which server', 'techServerPick', 'It picks the server by itself. It starts with Oracle, games go through Railway, and Render is only for when both are down.', { how: 'Leave Server on Automatic in Settings \u2192 Technical. If you pick one there, Simple Proxy stays on it.', fix: 'If a server is down, Simple Proxy moves to the next one by itself, and goes back once the first one answers.' }],
    ['Fastest server for each site', 'fastest server, quickest server, best server, nearest server, server for each site, switch server automatically, automatic server', 'nearToggle', 'A site you open for the first time goes through the server that reaches it fastest, and stays with it.', { off: 'Every site goes through the same server, except games.', fix: 'It only works with Server on Automatic, and not with the VPN or another relay on.' }],
    ['Private-mode relay', 'relay, relays, wisp', 'techRelayPick', 'A relay passes your pages along. They stay encrypted, so it only sees which sites you open and not what\u2019s on them.', {}],
    ['Backup relay', 'public relay', 'backupToggle', 'When your server doesn\u2019t answer within 8 seconds, Private mode uses a public relay until it does. Your pages stay encrypted.', { off: 'Pages wait until your server answers.' }],
    ['VPN', 'vpn, proxy list, socks5, socks, change my location, other country, different country, hide my ip, see my ip, see my address, country, change the country, change country, change ip, ip address, change address, my ip, location', 'vpnSetup', 'It sends Private mode through another address, so sites see that one and not the server\u2019s. You can use your own, or let it pick free public ones.', { noun: /\bvpn\b/, key: 'vpn', can: 'Sites never see your own address. They see the server\u2019s, or the VPN\u2019s while it\u2019s on. Leave Block WebRTC on too, or a site could still find yours.', how: 'Click VPN in the toolbar, or press {vpn}. In its window you can add your own server or let it pick a free one.', fix: 'Free public addresses are often slow or down. Press New route in the VPN window to try another, or turn the VPN off. While it\u2019s on but not working, nothing is sent.', safe: 'Your pages stay encrypted. But free public addresses belong to strangers, who can see which sites you open. Your own VPN is better.', where: 'It\u2019s the VPN button in the toolbar. Its setup is also in Settings \u2192 Technical.' }],
    ['Several relays at once', 'several relays, many relays, multiple relays', 'severalToggle', 'It uses ten public relays at once instead of one, so a slow one matters less. A site you\u2019re signed in to stays with its relay.', {}],
    ['Keep the same address', 'same address, address changes, same ip, ip keeps changing, sticky', 'stickPick', 'Sites see one address the whole time you use Simple Proxy. It helps with sites that sign you out when your address changes.', {}],
    ['How much at once', 'requests, connections, threads, idle connections, limits, load pictures ahead', 'onceReset', 'It\u2019s how much Simple Proxy loads at the same time. The normal numbers are best for most computers.', { go: 'tech', how: 'You can change the numbers in Settings \u2192 Technical, under How much at once. If something gets worse, Back to normal is right there.' }],
    ['Page renderer', 'renderer, render a page, interactive browser, live browser, remote browser', 'liveToggle', 'It\u2019s a real browser on another computer that opens pages which refuse to work here. You need to set one up yourself first.', { key: 'live', how: 'Set up a renderer first (the steps are in Proxy Settings on GitHub), and put its address and key in Settings \u2192 Technical. Then {live} opens a page in it.' }],
    ['TURN server', 'turn server, coturn, turn', 'turnUrl', 'With your own TURN server, calls and some games work without a site seeing your real address.', {}],
    ['Scramjet or Ultraviolet', 'scramjet, ultraviolet, uv, page engine, experimental, other engine', 'expEngine', 'They\u2019re two other ways to open pages. Try them when a site doesn\u2019t work in Private or Full mode.', { how: 'Go to Settings \u2192 Scramjet or Ultraviolet and pick one. Pick Built in to go back.' }],
    ['Chromebook', 'chromebook, chromebooks, chrome os', '', 'Simple Proxy works on a Chromebook.', { can: 'Yes. Open it in Chrome. If it\u2019s slow, turn on Lighter mode in Settings \u2192 General.', how: 'Open the file in Chrome: right-click it in Files, then Open with and Chrome. If it\u2019s slow, turn on Lighter mode in Settings \u2192 General.', go: 'general' }],
    ['Price', 'cost, price, free, subscription, pay for this, how much does it cost, how much is it', '', 'Simple Proxy is free. There\u2019s no account and nothing to pay.', { same: 1 }],
    ['Is it a virus', 'virus, malware', '', 'No. It\u2019s one web page that runs in your browser like any other. Anyone can read all of it: Settings \u2192 About, Source code.', { same: 1 }],
    ['Remove Simple Proxy', 'uninstall, delete simple proxy, remove simple proxy, delete this app', '', 'There\u2019s nothing installed. To remove everything, press Full reset in Settings \u2192 Files and backup, then delete the file.', { same: 1 }],
    ['Reset the shortcuts', 'reset shortcuts, reset the shortcuts, default shortcuts, reset my shortcuts, shortcuts back to normal', 'keysReset', 'It puts every shortcut back the way it came.', { how: 'Go to Settings \u2192 Keyboard shortcuts and press Reset to default.' }],
    ['Works partly', 'partly, works partly', '', 'The site opens, but something on it doesn\u2019t work here or wasn\u2019t tested, such as signing in. The list under Does it work? says what.', { same: 1 }],
    ['Controllers', 'controller, gamepad, xbox controller, playstation controller, ps4 controller, joystick', '', 'Madalin Stunt Cars 3 and Tag work with a controller. Plug it in and press a button on it. Whether another game does is up to that game.', { same: 1 }],
    ['Site scripts', 'scripts, javascript, run site scripts, js', 'scriptsToggle', 'It lets sites run their own code in Private mode: menus, videos, games and logins.', { off: 'Pages get simpler and faster, but menus, videos, games and logins stop working.' }],
    ['Private mode', 'private mode, private, is it private', '', 'Private mode puts the page together inside this file, and everything is encrypted on the way. It works for most sites, and it\u2019s the one to use.', { how: 'Go to Settings \u2192 General and pick Private under Mode.', where: 'It\u2019s in Settings \u2192 General, under Mode.', go: 'general' }],
    ['Full mode', 'full mode, full', '', 'In Full mode the server loads the pages for you. Use it for a site that doesn\u2019t work in Private mode. The server can then see the pages, so Private is better for anything personal.', { how: 'Go to Settings \u2192 General and pick Full under Mode.', where: 'It\u2019s in Settings \u2192 General, under Mode.', go: 'general' }],
    ['Private or Full', 'difference between private and full, private or full, private vs full, which mode, mode, modes, private and full', '', 'Private puts pages together on your computer, so nobody in between can read them. Full lets the server load them, which helps with a few stubborn sites. Use Private, and Full only when a site doesn\u2019t work.', { how: 'Go to Settings \u2192 General and pick one under Mode.', where: 'It\u2019s in Settings \u2192 General, under Mode.', go: 'general' }],
    ['Simple Proxy', 'simple proxy, how does it work, how this works, how it works, what is this, proxy, this app, this website, what can it do, how does simple proxy work, this thing, load the sites, load sites, load websites', '', 'Simple Proxy is a web browser inside one file. You type an address, it gets the page through a server, and shows it here in a tab. The site sees the server\u2019s address and not yours, and in Private mode the page stays encrypted on the way.', { how: 'Type an address or some words in the box at the top and press Enter. Each site opens in a tab here. Settings has everything else.', safe: 'In Private mode your pages are encrypted, so the server in between can\u2019t read them. It can see which sites you open. For banks, payments and exams, use your normal browser.' }],
    ['Your passwords', 'see my passwords, see my password, passwords i type, steal my password, passwords of sites, save my passwords', '', 'Passwords you type on a site go only to that site. In Private mode they\u2019re encrypted on the way, so neither the server nor the owner can read them.', { can: 'No, not in Private mode: passwords you type are encrypted on the way, so neither the server nor the owner can read them. In Full mode the server handles the page, so sign in with Private mode.', safe: 'In Private mode, yes. Passwords you type are encrypted on the way. In Full mode the server handles the page, so sign in with Private mode.' }],
    ['Who sees your history', 'see my history, see what i search, see my searches, see what sites, see which sites, see my tabs, know what i do', '', 'Your history stays in this browser. The owner can\u2019t read it, but can see which sites your open tabs are on.', { can: 'Your history stays in this browser, so nobody else can read it. But the owner can see which sites your open tabs are on.' }],
    ['Your privacy', 'who can see, can anyone see, can the owner see, see what i do, track me, tracking me, stop tracking, stop websites from tracking, spy, spying, watching me, what can the server see, can sites see me, privacy, anonymous', '', 'Sites see the server\u2019s address and not yours. In Private mode your pages and passwords are encrypted, so the server can\u2019t read them. The owner can see your internet address and which sites your open tabs are on. Your history and bookmarks stay in this browser.', { can: 'Sites see the server\u2019s address and not yours. In Private mode your pages and passwords are encrypted, so the server can\u2019t read them. The owner can see your internet address and which sites your open tabs are on. Your history and bookmarks stay in this browser.', how: 'Leave Block ads and trackers on. In Settings \u2192 Privacy and data, leave Separate cookies and Clean links on, and turn on Hide browser fingerprint. Then sites have a hard time following you.', go: 'privacy', safe: 'In Private mode, yes: your pages and passwords are encrypted on the way. The owner can see your address and which sites your open tabs are on. Use your normal browser for banks, payments and exams.' }],
    ['Your password here', 'password, login password, forgot password, what is the password, change password, change my password, change the password, wrong password, access', '', 'The password opens Simple Proxy. Only the owner can give it to you or change it.', { how: 'Only the owner can give you the password or change it, so ask them. I don\u2019t know it.', fix: 'Check capital letters first. If it still says it\u2019s wrong, the owner may have changed it, so ask them for the new one.', where: 'Ask the owner for it. I don\u2019t know it.' }],
    ['School and work blocks', 'school, unblock, unblocked, bypass, get around, blocked at school, teacher, firewall, goguardian, securly, filter, work block', '', 'I can\u2019t help with getting around blocks at a school or at work. Ask the people who run the network.', { same: 1 }],
    ['Google sign-in', 'google sign in, sign in with google, google login, google account, gmail, log in with google, continue with google', '', 'Google doesn\u2019t let its sign-in window work through a proxy.', { fix: 'Google doesn\u2019t let its sign-in window work through a proxy. Use the site\u2019s email and password instead, or open the site in a normal tab.', how: 'Use the site\u2019s email and password instead of the Google button. Google doesn\u2019t let its sign-in window work through a proxy.', can: 'Not with the Google button: Google doesn\u2019t let its sign-in window work through a proxy. Use the site\u2019s email and password instead.' }],
    ['Signing in to a site', 'sign in, log in, login, signin, cant log in, cant sign in, account, logging in', '', 'You can sign in to most sites with an email or username and a password.', { fix: 'Use the site\u2019s email and password, not a Google button. If it still doesn\u2019t work, press {route} for another connection and try again. Too many tries can lock an account, so stop after a few.', how: 'Open the site and sign in with its email and password, like in a normal browser. To stay signed in, leave Keep sites\u2019 data on.' }],
    ['Import session', 'import session, copy session, bring my login, cookies from chrome, paste cookies, import cookies, copy login', '', 'It brings your own sign-in to one site over from your normal browser.', { how: 'Open the site here, click the lock in the address bar, and pick Import session. It shows the steps. Never give what you copied to anyone, because it opens your account.', where: 'Click the lock in the address bar, then Import session.' }],
    ['Robot checks', 'captcha, captchas, recaptcha, robot, im not a robot, cloudflare, verify human, hcaptcha, prove im human, robot check', '', 'Some sites ask whether you\u2019re a robot, because many people share the server\u2019s address.', { fix: 'Answer it like you normally would. If it keeps coming back, press {route} for another connection. Some sites never let a proxy through, and nothing in Simple Proxy can change that.', how: 'Answer it like you normally would. If it comes back again and again, press {route} for another connection.' }],
    ['YouTube', 'youtube, youtube video, watch videos, yt, youtube videos', '', 'YouTube opens in a light player of its own, with search and quality choice.', { noun: /\b(youtube|yt)\b/, fix: 'If a video doesn\u2019t play, use the bar that shows up to try another way, pick a lower quality, or press {route} for another connection.', can: 'Yes. YouTube opens in a light player of its own, with search and quality choice.', how: 'Type youtube.com in the address bar, or open a video\u2019s link.' }],
    ['Reddit', 'reddit', '', 'Reddit often blocks visitors who aren\u2019t signed in through a proxy.', { noun: /\breddit\b/, how: 'Open reddit.com/login here and sign in with your username and password, not a Google button. Signed in, Reddit blocks much less.', fix: 'Reddit blocks many visitors who aren\u2019t signed in. Sign in at reddit.com/login, press {route} for another connection, or use the Open in Redlib button when it shows up.', can: 'Partly. Reddit often blocks visitors who aren\u2019t signed in. Signing in, another connection ({route}) or the Open in Redlib button can help.' }],
    ['Netflix and other video services', 'netflix, hulu, disney plus, hbo, prime video, disney', '', 'They don\u2019t play through a proxy, because their videos are copy-protected.', { same: 1, noun: /\b(netflix|hulu|disney plus|hbo|prime video)\b/ }],
    ['Minecraft and Fortnite', 'minecraft, fortnite, valorant, gta, rocket league, call of duty, among us', '', 'Games like Minecraft, Fortnite, Roblox and Rocket League are programs you install. Simple Proxy only opens websites, so they can\u2019t run in here. Their websites do open.', { same: 1 }],
    ['New tab', 'open a tab, new tab, tabs, tab', '', 'Each site opens in a tab, like in a normal browser.', { key: 'newTab', how: 'Press {newTab}, or click the + next to your tabs.' }],
    ['Temporary tab', 'temporary tab, temp tab, private tab, incognito tab', '', 'It\u2019s a tab that forgets its logins when you close it.', { key: 'tempTab', how: 'Press {tempTab}.' }],
    ['Close tab', 'close tab, close a tab', '', 'It closes the tab you\u2019re on.', { key: 'closeTab', how: 'Press {closeTab}, or click the \u00D7 on the tab.' }],
    ['Pin a tab', 'pin a tab, pin, pinned, unpin, pinned tab', '', 'A pinned tab stays at the left, stays loaded, and needs a second press to close.', { how: 'Right-click the tab and pick Pin tab.' }],
    ['Close other tabs', 'close all tabs, close all, close other tabs, too many tabs', '', 'It closes every tab but one.', { how: 'Right-click the tab you want to keep, and pick Close other tabs.' }],
    ['Save a picture', 'save a picture, save picture, save an image, save image, download a picture, download picture', '', 'You can save any picture on a page.', { how: 'Right-click the picture and pick Save the picture. It goes to your Downloads.' }],
    ['Print', 'print, printer, printing, print a page', '', 'It prints the page, or saves it as a PDF.', { how: 'Right-click the tab and pick Print.' }],
    ['Reopen a closed tab', 'closed tab, reopen closed tab, get back tab, undo close, closed by accident', '', 'It brings back the last tab you closed.', { key: 'reopen', how: 'Press {reopen}.' }],
    ['Split view', 'split screen, split view, two sites, side by side, split', '', 'It shows two sites side by side.', { key: 'split', how: 'Press {split}, and press it again to go back to one.' }],
    ['Reader', 'reader, reader view, reading mode, just the text, article', '', 'It shows just the text of an article, without everything around it.', { key: 'reader', how: 'Open the article and press {reader}.' }],
    ['Read aloud', 'read aloud, read to me, text to speech, speak, read out loud, listen', '', 'It reads the page to you.', { key: 'speak', how: 'Press {speak} to start, and again to stop.' }],
    ['Notes', 'notes, todo, to do list, write something down, note', '', 'It\u2019s a place for notes and a to-do list next to your pages.', { key: 'notes', how: 'Press {notes}.' }],
    ['Screenshot', 'screenshot, screen shot, picture of the page, capture, screen capture', '', 'It takes a picture of the page.', { key: 'shot', how: 'Press {shot}. Then you can save or copy the picture.', where: 'After {shot} you choose whether to save or copy it. Saved ones go to your normal Downloads folder.' }],
    ['Downloads', 'download, downloads, downloaded file, save a file, where did my file go, downloading', '', 'It lists the files you downloaded from sites here.', { key: 'downloads', how: 'Click the file\u2019s link on the site, as usual. Then press {downloads} to see it.', where: 'Press {downloads} to see them. Your browser also puts them in your normal Downloads folder.' }],
    ['Get Simple Proxy', 'install this, download this, download simple proxy, get the file, newest file, install simple proxy, chromebook file', '', 'Simple Proxy is one file that you open in your browser.', { how: 'Go to Settings \u2192 About, open Source code, and download it from the GitHub page.', go: 'about' }],
    ['Does it work?', 'list of sites, which sites work, what sites work, does it work list, sites that work', '', 'It\u2019s a list of sites and how well they work here.', { key: 'works', how: 'Press {works}, and type the name of a site to find it.' }],
    ['Mute a tab', 'mute, unmute, sound, no sound, volume, audio', '', 'It turns the sound of a tab off or on.', { key: 'mute', how: 'Press {mute}, and press it again for sound.', fix: 'Press {mute} in case the tab is muted. Then click once inside the page: browsers often block sound until you do.' }],
    ['Zoom', 'zoom, zoom in, zoom out, bigger, smaller, text size, make text bigger, text bigger, letters bigger, words bigger, letters smaller, too small, too big', '', 'It makes a page bigger or smaller. It\u2019s remembered for each site.', { how: 'Press {zoomIn} for bigger, {zoomOut} for smaller, and {zoomReset} for the normal size.', key: 'zoomIn' }],
    ['Full screen', 'full screen, fullscreen, hide the toolbar, hide tabs', '', 'It hides the tabs and the toolbar.', { key: 'full', how: 'Press {full}, and press it again to come back.' }],
    ['Find in page', 'find in page, find a word, search in page, search the page, ctrl f', '', 'It looks for words on the page you\u2019re on.', { key: 'find', how: 'Press {find} or Ctrl+F, and type the word. Enter goes to the next one.' }],
    ['Inspect tools', 'inspect, inspect element, developer tools, devtools, dev tools', '', 'They show how a page is built: its elements, console, network and storage.', { key: 'inspect', how: 'Press {inspect} while a page is open.' }],
    ['Home', 'home, home screen, home page, homepage, start page', '', 'The home screen has your bookmarks, your history and a search box.', { key: 'home', how: 'Press {home}, or click the house in the toolbar.' }],
    ['Settings', 'settings, options, preferences, setting', '', 'Settings has everything you can change.', { key: 'settings', how: 'Press {settings}, or click the gear in the toolbar. Search settings at the top finds one by its name.', go: 'general' }],
    ['Updates', 'update, updates, newest version, version, new version, latest version, check for updates', 'verText', 'Simple Proxy looks for a new version once a day and tells you when there is one.', { how: 'Go to Settings \u2192 About and press Check for updates.', go: 'about' }],
    ['What\u2019s new', 'whats new, new features, changes, changelog, what changed, added', '', 'It lists what changed in each version.', { where: 'It\u2019s in Settings \u2192 What\u2019s new.', say: function () { var n = NEWS[0]; return 'The newest update: ' + n.line + ' It brought: ' + n.what.map(function (w) { return w[0]; }).join(', ') + '. The older ones are in Settings \u2192 What\u2019s new.'; }, how: 'Go to Settings \u2192 What\u2019s new.', go: 'news' }],
    ['Suggestions', 'suggestion, suggest, contact the owner, report a bug, report, feedback, bug, idea, message the owner, tell the owner, contact, report a problem', 'suggText', 'It sends an idea or a problem straight to the owner.', { how: 'Go to Settings \u2192 Suggestions, write it down, and press Send to the owner.', fix: 'Go to Settings \u2192 Suggestions, write down what goes wrong, and press Send to the owner.', go: 'suggest' }],
    ['The owner', 'who made this, who made simple proxy, owner, creator, who made it, developer, who owns, made by', '', 'Simple Proxy is made by pratheek3567. You can write to them in Settings \u2192 Suggestions.', { go: 'suggest' }],
    ['Help button', 'hide the question mark, question mark button, round button, help icon', 'helpBtnToggle', 'The round ? at the bottom right opens this help on any page.', { off: 'Then the ? is hidden. {help} still opens the help.', key: 'help' }],
    ['Answer other questions', 'looking things up, look things up, unrelated questions, wikipedia answers, stop wikipedia', 'helpWebToggle', 'The help also answers questions that aren\u2019t about Simple Proxy. It looks them up on Wikipedia and Wikidata, without your cookies.', { off: 'Then it only answers questions about Simple Proxy, plus math and the time.' }],
    ['Questions about the page', 'ask about this page, ask about a site, page questions, read the page, see my page, can you see my screen, see what site im on, stop reading my page', 'helpPageToggle', 'You can ask this help about the page that\u2019s open: what it\u2019s about, who wrote it, what it costs, or anything it says. It reads the page on this computer and sends it nowhere.', { off: 'Then it still shows which site you\u2019re on, but doesn\u2019t read the page.', how: 'Open a page, press the ? and ask. \u201CSummarize this page\u201D works too.', safe: 'Yes. The page\u2019s text stays on this computer. Only when the page has no answer, your question (not the page) is looked up on Wikipedia, and you can turn that off with Answer other questions.' }],
    ['Help window', 'move the help, move this window, move the chat, minimize the help, minimize the chat, maximize the help, make the chat bigger, resize the help, help in the way', '', 'This help is a window. Drag it by its top bar, drag an edge or a corner to change its size, and use the buttons at its top right to minimize, maximize or close it. It remembers where you put it.', { how: 'Drag the top bar. Double-clicking it makes the window full size and back.' }],
    ['This help', 'help chat, this chat, are you an ai, are you ai, are you real, who are you, chatbot, are you human, are you chatgpt, robot chat, question mark', '', 'I\u2019m the help of Simple Proxy. I\u2019m a program inside this file, not a person and not a big AI like ChatGPT. I know Simple Proxy and its games. Questions about other things are looked up on Wikipedia, and everything else stays on this computer.', { key: 'help', how: 'Ask in your own words, like \u201CHow do I turn on dark mode?\u201D. If I\u2019m wrong, press \u201CSomething wrong?\u201D under the answer.' }],
    ['Games', 'games, games page, play games, where are the games, game list, play a game, game, game is slow, game slow, game lag, game laggy, game is laggy, game wont start, game not working, game wont load', '', 'The Games page has the owner\u2019s games on top, and thousands of free ones below, with a search.', { key: 'games', how: 'Press {games}, or click the gamepad in the toolbar.', where: 'Click the gamepad in the toolbar, or press {games}.', fix: 'Reload the game first. If it still doesn\u2019t start, press {route} for another connection. If it\u2019s slow or looks wrong, turn off Graphics fingerprint protection in Settings \u2192 General and close other tabs.', go: '*games' }],
    ['Madalin Stunt Cars 3', 'madalin, stunt cars, madalin stunt cars, msc, msc3, car game, stunt cars 3, madalin 3', '', 'You drive supercars on huge stunt maps, alone or online with friends. It\u2019s the version to use. Stunt Cars 2 and Multiplayer are older.', { noun: /madalin|\bmsc\b|\bmsc3\b|stunt cars/, controls: 'Steer and drive with the arrow keys. The keyboard button on a map lists every key. A controller works too: the stick steers, the triggers are gas and brake, A is nitro and B is the handbrake.', friends: 'Open the game, press Multiplayer, and make a room or join one. Your friends join the same room from there.', how: 'Open Games and press Link on Madalin Stunt Cars 3. Steer with the arrow keys or a controller. Its Multiplayer button is for playing with friends.', fix: 'The first load is big, so give it a few minutes. If it\u2019s laggy, press Alt+G inside the game and pick Fastest. If it\u2019s stuck, refresh the page.', go: '*games' }],
    ['Madalin Stunt Cars 2', 'stunt cars 2, madalin 2, msc2, msc 2', '', 'It\u2019s the older Madalin game. It still works, but Stunt Cars 3 is the one that gets updates.', { noun: /stunt cars 2|madalin 2|madalin cars 2|msc ?2/, how: 'Open Games and press Link on Madalin Stunt Cars 2.', go: '*games' }],
    ['Madalin Cars Multiplayer', 'madalin multiplayer, cars multiplayer, madalin cars multiplayer', '', 'You drive around with other players online. It\u2019s an older game that doesn\u2019t get updates. Stunt Cars 3 has multiplayer too.', { noun: /cars multiplayer|madalin multiplayer/, how: 'Open Games and press Link on Madalin Cars Multiplayer.', go: '*games' }],
    ['Tag', 'tag, tag game, freeze tag, infection, hot potato, hide and seek', '', 'You chase or run, in 2D or 3D. It has five games: classic tag, infection, freeze tag, hot potato, and hide and seek.', { noun: /\btag\b(?! (on|in|of))/, controls: 'Player one moves with W A S D, and player two with the arrow keys. A controller and touch work too.', friends: 'Two of you can play on one computer: one uses W A S D, the other the arrow keys. Online, up to 8 can play: make a game and send the others its code or link.', how: 'Open Games and press Link on Tag. Player one moves with W A S D, and player two with the arrow keys. You can also play against bots, or online with up to 8 players with a code.', go: '*games' }],
    ['PolyTrack Ranked', 'polytrack, poly track, polytrack ranked', '', 'It\u2019s a low-poly racing game with ranked leaderboards, daily and weekly events, and ghosts to race against.', { noun: /poly ?track/, how: 'Open Games and press Play here on PolyTrack Ranked.', go: '*games' }],
    ['Rocketpult', 'rocketpult, rocket pult, rocket game', '', 'You launch a rocket as far as it can go, upgrade it, and try again.', { noun: /rocket ?pult/, how: 'Open Games and press Play here on Rocketpult.', go: '*games' }],
    ['Apple Catcher', 'apple catcher, catch apples, apple, apples', '', 'It\u2019s the small game you can play while a page loads.', { noun: /apple catcher/, key: 'apple', how: 'Press {apple}, or click the button that shows while a page is loading. Esc closes it.', go: 'keys' }]
  ];
  // Words that say what is asked, and words that say nothing.
  var HELP_STOP = ' a an the i im ive me my mine you your yours it its is are am was were be been do does did done to of in on at for from with without and or but if so as by this that these those there here can could would should will shall may might must have has had get gets got make makes let want wanna need like just please pls plz help tell show explain say ask know me what whats which who how hows where wheres when why about into out up down over under any some all every very really too also then than not no dont doesnt didnt cant cannot wont isnt arent thing things stuff something anything someone ok okay hey hi hello yo um uh turn turned turning on off enable enabled disable disabled use using used work works working put set go going way question setting mean means option button feature stop start allow give see find happen happens when whenever actually basically even still keep now right again bro dude sir good bad best better much many more most one ones change switch activate deactivate remove open run problem issue wrong broken possible able getting going trying tried try gets safe dangerous secure fix fixing site sites website page lot always sometimes suddenly called named wants because yes please rid everything stuff back ';
  var HELP_UNRELATED = 'That doesn\u2019t relate to Simple Proxy, so I can\u2019t answer it for now. You can ask me about a setting, a game, or how something here works.';
  var helpIndex = null, helpOpen = false, helpLast = null, helpDo = null, helpNow = false, helpTurn = 0;

  function helpWords(s) { return String(s).toLowerCase().replace(/['\u2019]/g, '').split(/[^a-z0-9\u00c0-\uffff]+/).filter(Boolean); }
  // "blocking", "blocked" and "blocks" are one word.
  function helpStem(w) {
    if (w.length > 5 && /ing$/.test(w)) w = w.slice(0, -3).replace(/([^aeiouls])\1$/, '$1');
    else if (w.length > 4 && /ed$/.test(w)) w = w.slice(0, -2).replace(/([^aeiouls])\1$/, '$1');
    else if (w.length > 4 && /ies$/.test(w)) w = w.slice(0, -3) + 'y';
    else if (w.length > 3 && /[^s]s$/.test(w)) w = w.slice(0, -1);
    return w.length > 4 ? w.replace(/e$/, '') : w;
  }
  // Words that say nothing about the topic, also with two letters swapped ("waht").
  function helpStop(w) {
    if (HELP_STOP.indexOf(' ' + w + ' ') >= 0 || /^\d$/.test(w)) return true;
    for (var i = 0; w.length > 3 && i < w.length - 1; i++) if (w[i] !== w[i + 1] && HELP_STOP.indexOf(' ' + w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2) + ' ') >= 0) return true;
    return false;
  }
  // How many letters are different, up to 2 (two swapped ones count as one).
  function helpApart(a, b) {
    if (Math.abs(a.length - b.length) > 2) return 3;
    var p = null, q = [], i, j;
    for (j = 0; j <= b.length; j++) q[j] = j;
    for (i = 1; i <= a.length; i++) {
      var r = [i];
      for (j = 1; j <= b.length; j++) {
        r[j] = Math.min(q[j] + 1, r[j - 1] + 1, q[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (p && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) r[j] = Math.min(r[j], p[j - 2] + 1);
      }
      p = q; q = r;
    }
    return q[b.length];
  }
  function helpMake() {
    if (helpIndex) return helpIndex;
    var list = HELP.map(function (h) { return { name: h[0], el: h[2], what: h[3], x: h[4], phrases: h[1].split(', ').concat(h[0]) }; });
    // Settings that came later and have no answer of their own yet: their own words.
    var have = {}; list.forEach(function (t) { if (t.el) have[t.el] = 1; });
    document.querySelectorAll('.spanes .srow').forEach(function (row) {
      var b = row.querySelector('.what b'), d = row.querySelector('.what span'), e = row.querySelector('input[id], select[id], button[id]');
      if (!b || !d || !e || !d.textContent.trim() || [].some.call(row.querySelectorAll('[id]'), function (y) { return have[y.id]; }) || list.some(function (t) { return t.name === b.textContent; })) return;
      if (row.closest('[data-pane=about]')) return;
      list.push({ name: b.textContent.trim(), el: e.id, what: d.textContent.trim(), x: {}, phrases: [b.textContent.trim()].concat((ALSO[e.id] || '').split(' ').filter(Boolean)) });
    });
    var df = {}, vocab = {};
    list.forEach(function (t) {
      t.words = {}; t.pairs = [];
      t.phrases.forEach(function (p, n) {
        var all = helpWords(p), w = all.map(helpStem).filter(Boolean), title = n === t.phrases.length - 1;
        if (all.length > 1) t.pairs.push(' ' + w.join(' ') + ' ');
        all.forEach(function (raw, i) { if (HELP_STOP.indexOf(' ' + raw + ' ') < 0 || all.length === 1) t.words[w[i]] = Math.max(t.words[w[i]] || 0, all.length === 1 || title && !t.x.noun ? 3 : 1); });
      });
      Object.keys(t.words).forEach(function (w) { df[w] = (df[w] || 0) + 1; vocab[w] = 1; });
    });
    return helpIndex = { list: list, df: df, vocab: Object.keys(vocab) };
  }
  // What kind of answer is asked for.
  function helpKind(q) {
    if (/\bcontrol(s|ler|lers)?\b|\b(nitro|handbrake|drift)\b|\bwhat keys\b|\bhow do i (steer|move|drive)\b/.test(q)) return 'controls';
    if (/\b(friends?|online|together|multiplayer|two players|2 players|room|lobby)\b/.test(q)) return 'friends';
    if (/\b(shortcut|hotkey|keybind|which key|what key|key for|what do i press|button do i press|keys? (to|for))\b/.test(q)) return 'key';
    if (/^(is|are)\b.*\b(on|off|enabled|disabled|turned on|active)\b|\b(do i have|have i got)\b.*\bon\b/.test(q)) return 'state';
    if (/\b(what happens|what if|what would)\b/.test(q)) return 'effect';
    if (/\b(turn|switch|shut)(ing)? (\S+ ){0,6}off\b|\b(disable|deactivate|stop|get rid of|remove|no more|hide the|dont want)\b/.test(q)) return 'off';
    if (/\b(turn|switch)(ing)? (\S+ ){0,6}on\b|\b(enable|activate)\b/.test(q)) return 'on';
    if (/\b(where|find|locate|which (part|page|section|tab))\b/.test(q)) return 'where';
    if (/\b(safe|dangerous|secure|trust|risky)\b/.test(q)) return 'safe';
    if (/\b(not|isnt|doesnt|dont|wont|cant|didnt|never|stopped|broken|broke|stuck|slow|lag|laggy|lagging|problem|issue|error|fix|fail|fails|failed|crash|crashes|crashing|bug|keeps|blank|wrong|freezing|frozen|buffering|blocked|blocks|logs me|signs me|no sound|no audio|keep \w+ing|faster|down|not see|gone|lost|missing|blurry)\b/.test(q)) return 'fix';
    if (/^(can|could|does|do|will|is it possible|am i able)\b/.test(q) || /\bable to\b/.test(q)) return 'can';
    if (/\b(how (do|can|to|would|should|could)|how i|change|set up|setup|set|make|switch|use|want to|need to|play|open|delete|clear|controls?)\b/.test(q)) return 'how';
    if (/\bwhy\b/.test(q)) return 'why';
    return 'what';
  }
  // The topics a question is about, best first, and how much of it is known here.
  function helpFind(text) {
    var ix = helpMake(), raw = helpWords(text), line = ' ' + raw.map(helpStem).join(' ') + ' ', N = ix.list.length;
    var asked = raw.filter(function (w, i) { return !helpStop(w) && raw.indexOf(w) === i; }), known = 0;
    // "Shortcut for screenshot" is about the screenshot.
    if (helpKind(raw.join(' ')) === 'key') { var rest = asked.filter(function (w) { return !/^(short ?cuts?|hot ?keys?|keys?|keybinds?|press|button)$/.test(w); }); if (rest.length) { asked = rest; line = ' ' + rest.map(helpStem).join(' ') + ' '; } }
    var words = asked.map(function (w) {
      var s = helpStem(w), m = null;
      if (ix.df[s]) m = { w: s, k: 1 };
      else if (s.length === 4) ix.vocab.some(function (v) { return v.length === 4 && helpApart(s, v) === 1 && v.split('').sort().join('') === s.split('').sort().join('') && (m = { w: v, k: 0.9 }); });
      else if (s.length >= 5) {
        var far = s.length >= 7 ? 2 : 1, best = far + 1;
        ix.vocab.forEach(function (v) { if (v.length < 5 || v[0] !== s[0] && s.length < 6) return; var d = helpApart(s, v); if (d < best) { best = d; m = { w: v, k: d === 1 ? 0.8 : 0.6 }; } });
      }
      if (m) known++;
      return m;
    }).filter(Boolean);
    var plainQ = raw.join(' ');
    var got = ix.list.map(function (t) {
      var n = 0, phrase = 0;
      words.forEach(function (m) { if (t.words[m.w]) n += t.words[m.w] * m.k * Math.log(1 + N / ix.df[m.w]); });
      t.pairs.forEach(function (p) { if (line.indexOf(p) >= 0) phrase = Math.max(phrase, p.trim().split(' ').length); });
      var noun = !!(t.x.noun && t.x.noun.test(plainQ));
      // All the words of its name, or exactly what it's also called.
      if (n && helpWords(t.name).every(function (w) { return helpStop(w) || line.indexOf(' ' + helpStem(w) + ' ') >= 0; })) n += 3;
      if (n && t.phrases.some(function (p) { return p.toLowerCase() === asked.join(' '); })) n += 6;
      return { t: t, n: n + phrase * 7 + (noun ? 30 + String(t.x.noun).length / 10 : 0), phrase: phrase, noun: noun };
    }).filter(function (x) { return x.n > 0; }).sort(function (a, b) { return b.n - a.n; });
    return { got: got, share: asked.length ? known / asked.length : 1, asked: asked };
  }
  function helpTopic(name) { return helpMake().list.filter(function (t) { return t.name === name; })[0]; }
  function helpEl(t) { return !t.el ? null : t.el[0] === '#' ? $(t.el.slice(1)) : $(t.el); }
  // "Settings → General, under Browsing"
  function helpPane(name) { var b = document.querySelector('#snav button[data-pane=' + name + ']'); return 'Settings \u2192 ' + (b ? b.textContent.trim() : 'General'); }
  function helpPath(t, other) {
    var e = other || helpEl(t), pane = e && e.closest('.spane'); if (!pane) return '';
    var b = document.querySelector('#snav button[data-pane=' + pane.dataset.pane + ']'), card = e.closest('.scard'), h = card && card.querySelector('h4');
    return 'Settings \u2192 ' + (b ? b.textContent.trim() : 'General') + (h && h.textContent.trim() ? ', under ' + h.textContent.trim() : '');
  }
  function helpKeys(s) { return String(s).replace(/\{(\w+)\}/g, function (m, a) { return keymap[a] ? kname(a) : 'its shortcut (none is set)'; }); }
  function helpIsSwitch(e) { return !!e && e.tagName === 'INPUT' && e.type === 'checkbox'; }
  // The choices of a setting that isn't a switch.
  function helpChoices(t) {
    var e = helpEl(t); if (!e) return [];
    if (e.tagName === 'SELECT') return [].filter.call(e.options, function (o) { return !o.disabled && !o.hidden; }).map(function (o) { return { name: o.textContent.trim(), on: o.selected, pick: function () { e.value = o.value; e.dispatchEvent(new Event('change', { bubbles: true })); } }; });
    if (e.id === 'skins') return [].map.call(e.querySelectorAll('button'), function (b) { return { name: b.textContent.trim(), on: b.classList.contains('on') || b.getAttribute('aria-pressed') === 'true', pick: function () { b.click(); } }; });
    return [];
  }
  function helpAnswer(t, kind, text) {
    var e = helpEl(t), sw = helpIsSwitch(e), x = t.x, path = helpPath(t), locked = !!limitOff('settings'), btns = [], say;
    var where = x.where || (path ? 'It\u2019s in ' + path + '.' : ''), low = ' ' + helpWords(text).join(' ') + ' ';
    var show = locked && e && e.closest('.spane') || !helpSpot(t) ? [] : [helpShow(t)], run = sw || locked ? null : helpRun(t), now = helpNow;
    if (x.same) return { say: t.what, btns: [] };
    if (kind === 'controls' || kind === 'friends') { if (x[kind]) return { say: x[kind], btns: (run ? [run] : []).concat(show) }; kind = 'how'; }
    // "Change the search engine to Google"
    if (kind === 'off' && !sw && !/\b(reset|back)\b/.test(low)) {
      var no = helpChoices(t).filter(function (c) { return /^(off|never|none)\b/i.test(c.name); })[0];
      if (no && no.on) return { say: t.name + ' is off already.', btns: show };
      if (no && !locked && now) { var had = e.value; no.pick(); helpDone('Done. ' + t.name + ' is off now.', function () { e.value = had; e.dispatchEvent(new Event('change', { bubbles: true })); }); return { done: 1 }; }
      if (no && !locked) return { say: 'Press the button below, or go to ' + path + ', and pick ' + no.name + '.', btns: [['Do it for me', function () { no.pick(); helpSay('Done. ' + t.name + ' is off now.', []); }]].concat(show) };
    }
    if (/how|on|what|can/.test(kind) && !sw) {
      var pick = helpChoices(t).filter(function (c) { var n = helpWords(c.name).join(' '); return n && low.indexOf(' ' + n + ' ') >= 0; }).sort(function (a, b) { return b.name.length - a.name.length; })[0];
      if (pick && pick.on) return { say: t.name + ' is set to ' + pick.name + ' already.', btns: show };
      if (pick && !locked && now) { var old = helpChoices(t).filter(function (c) { return c.on; })[0]; pick.pick(); helpDone('Done. ' + t.name + ' is set to ' + pick.name + ' now.' + (x.then ? ' ' + x.then : ''), old ? old.pick : null); return { done: 1 }; }
      if (pick && !locked && /\b(to|use|set|change|make|switch|want|pick|as)\b/.test(low)) return { say: 'You can pick ' + pick.name + ' in ' + path + ', next to ' + t.name + ', or I can do it for you.' + (x.then ? ' ' + x.then : ''), btns: [['Do it for me', function () { var old = helpChoices(t).filter(function (c) { return c.on; })[0]; pick.pick(); helpDone('Done. ' + t.name + ' is set to ' + pick.name + ' now.', old ? old.pick : null); }]].concat(show) };
    }
    if (kind === 'key') {
      if (x.key) say = keymap[x.key] ? 'Press ' + kname(x.key) + '.' + (keysOn ? '' : ' Shortcuts are turned off right now, so turn them on in Settings \u2192 Keyboard shortcuts first.') : t.name + ' has no shortcut right now. You can give it one in Settings \u2192 Keyboard shortcuts.';
      else if (t.name === 'Keyboard shortcuts') say = x.where; else say = t.name + ' has no shortcut. ' + where;
    } else if (kind === 'state') {
      var c = helpChoices(t).filter(function (o) { return o.on; })[0];
      if (sw) { say = (/\b(off|disabled)\b/.test(low) === !e.checked ? 'Yes' : 'No') + ', ' + t.name + ' is ' + (e.checked ? 'on' : 'off') + '.'; if (!locked && !x.ask) btns.push(helpFlip(t, !e.checked)); }
      else say = c ? t.name + ' is set to ' + c.name + '.' : t.what;
    } else if ((kind === 'on' || kind === 'off') && sw) {
      var on = kind === 'on';
      // "How do I stop ads" means turning the blocker on.
      if (kind === 'off' && /\b(stop|get rid of|remove|no more|dont want|block)\b/.test(low) && !/\b(turn|disable|switch)\b/.test(low) && /^(Block|Clean|Hide|Separate|Ask)/.test(t.name)) on = true;
      if (e.checked === on) say = t.name + ' is ' + (on ? 'on' : 'off') + ' already.' + (!on && x.off ? '' : '');
      else if (locked) say = 'The owner turned off Settings for you, so only they can change this.';
      else if (now && !x.ask) { helpFlip(t, on)[1](); return { done: 1 }; }
      else {
        say = t.name + ' is ' + (e.checked ? 'on' : 'off') + ' right now. You can turn it ' + (on ? 'on' : 'off') + ' in ' + path + (x.ask ? '. Open tabs are affected, so I leave this one to you.' : ', or I can do it for you.') + (!on && x.off ? ' While it\u2019s off: ' + x.off.charAt(0).toLowerCase() + x.off.slice(1) : '');
        if (!x.ask) btns.push(helpFlip(t, on));
      }
    } else if (kind === 'effect') {
      say = /\b(off|disable|without)\b/.test(low) && x.off ? x.off : t.what;
    } else if (kind === 'where') say = where || (x.how ? x.how : t.what);
    else if (kind === 'safe') say = x.safe || t.what;
    else if (kind === 'fix') say = sw && e.checked && x.fixOn || x.fix || t.what + (x.how ? ' ' + x.how : '');
    else if (kind === 'can') say = x.can || (x.how ? 'Yes. ' + x.how : sw ? 'Yes. ' + t.what + ' It\u2019s ' + (e.checked ? 'on' : 'off') + ' right now.' : t.what + (path ? ' ' + where : ''));
    else if (kind === 'how') say = sw && e.checked && x.howOn || x.how || (sw ? t.what + (e.checked ? ' It\u2019s on already. ' + where : ' It\u2019s off right now. You can turn it on in ' + path + (x.ask ? '.' : ', or I can do it for you.')) : path ? 'Go to ' + path + (e.tagName === 'SELECT' ? ', and pick one next to ' + t.name + '.' : '.') : t.what);
    else if (kind === 'on' || kind === 'off') say = x.how || t.what + (path ? ' ' + where : '');
    else if (kind === 'why') say = sw && e.checked && x.fixOn || x.fix || t.what;
    else say = x.say ? x.say() : t.what;
    if ((kind === 'how' || /fix|why/.test(kind) && /^Turn on/.test(say)) && sw && !e.checked && !x.ask && !locked) btns.push(helpFlip(t, true));
    if (run && !btns.length && kind !== 'state') btns.push(run);
    return { say: say, btns: btns.concat(show).slice(0, 2) };
  }
  /* A site by its name ("does roblox work"), from the list under "Does it work?". */
  function helpSite(text) {
    var q = text.toLowerCase(), dom = (/\b((?:[a-z0-9-]+\.)+(?:com|org|net|io|gov|edu|tv|fun|me|gg|co|app|ai|so|it|us|uk|in|dev|lol|one|be))\b/.exec(q) || [])[1], hosts = {};
    Object.keys(worksSaid).concat(SITE_CHECKS.list.map(function (x) { return x[0]; }), KNOWN_HOSTS).forEach(function (h) { hosts[h] = 1; });
    if (/\bgoogle\b/.test(q) && !/\b(sign|log|login|account|search|translate|engine|with|button|maps|docs|drive)\b/.test(q)) return { h: 'google.com', v: siteVerdict('google.com') };
    if (dom) { dom = dom.replace(/^www\./, ''); return { h: dom, v: siteVerdict(dom) }; }
    var line = ' ' + helpWords(q).join(' ') + ' ', best = '', size = 0, also = { insta: 'instagram.com', fb: 'facebook.com', whatsapp: 'web.whatsapp.com', twitter: 'x.com', steam: 'store.steampowered.com', wiki: 'wikipedia.org', 'chat gpt': 'chatgpt.com', 'khan academy': 'khanacademy.org', 'google earth': 'earth.google.com', 'cool math': 'coolmathgames.com', 'coolmath games': 'coolmathgames.com', 'crazy games': 'crazygames.com', 'character ai': 'character.ai', 'snap chat': 'snapchat.com' };
    Object.keys(also).forEach(function (k) { if (line.indexOf(' ' + k + ' ') >= 0 && k.length > size) { best = also[k]; size = k.length; } });
    Object.keys(hosts).forEach(function (h) {
      var p = h.split('.'), n = p[p.length - 2];
      // Names that are ordinary words only count with their ending.
      if (!n || n.length < 3 || /^(x|one|history|weather|fast|target|python|dictionary|typing|code|figma1|google|microsoft|play|web|cards|notion1|medium|vocabulary|gov|state|ted|tag|games|sudoku|chess)$/.test(n)) return;
      if (line.indexOf(' ' + n + ' ') >= 0 && n.length > size) { best = h; size = n.length; }
    });
    return best ? { h: best, v: siteVerdict(best), named: size } : null;
  }
  function helpSiteAnswer(s, kind) {
    var open = ['Open ' + s.h, function () { newTabFrom('https://' + s.h + '/'); }], list = ['See the list', function () { openWorks(); $('worksFind').value = s.h; drawWorks(); }];
    if (!s.v) return { say: 'I don\u2019t have ' + s.h + ' on my list, so I can\u2019t say. Try opening it. If it doesn\u2019t load, ' + helpKeys('press {route} for another connection.'), btns: [open] };
    var why = s.v.why.split(' \u00B7 ').filter(function (x) { return !/^Tested /.test(x); }).join('. ').replace(/ ?Tested \w+ \d+, \d+$/, '').replace(/\.\./g, '.').trim();
    if (why && !/[.!?]$/.test(why)) why += '.';
    var say = (s.v.s === 'y' ? (kind === 'fix' ? s.h + ' normally works here.' : 'Yes, ' + s.h + ' works here.') : s.v.s === 'p' ? s.h + ' works partly.' : 'No, ' + s.h + ' doesn\u2019t work here.') + (why ? ' ' + why : '');
    if (kind === 'fix' && s.v.s !== 'n') say += ' ' + helpKeys('Reload it first, then press {route} for another connection.');
    return { say: say, btns: s.v.s === 'n' ? [list] : [open, list] };
  }
  /* A game by its name ("do you have slope"). */
  function helpGame(text) {
    var w = helpWords(text), gameish = /\b(play|games?|have|got)\b/i.test(text), names = helpGame.names, best = null, i, n;
    if (!names) { names = helpGame.names = {}; PICKS.concat(webGames(), tinyGames()).forEach(function (g) { var k = helpWords(g[2]).join(' '); if (k && !names[k]) names[k] = g; }); }
    for (n = Math.min(6, w.length); n >= 1 && !best; n--) for (i = 0; i + n <= w.length; i++) {
      var k = w.slice(i, i + n).join(' ');
      if (!Object.prototype.hasOwnProperty.call(names, k)) continue;
      if (!/[a-z] \d/.test(k) && k.split(' ').every(function (y) { return helpStop(y) || /^games?$/.test(y); })) continue;
      // The rest of the question says nothing else: it's about this game.
      var left = w.slice(0, i).concat(w.slice(i + n)).every(function (y) { return helpStop(y) || /^(games?|play)$/.test(y); });
      if (n === 1 && !(left && (gameish || w.length === 1 || /\d/.test(k)))) continue;
      best = { g: names[k], words: n, all: w.length, left: left }; break;
    }
    return best;
  }
  function helpLook(q) { return ['Show in Games', function () { openGames(); $('moreFind').value = q; $('moreForm').requestSubmit(); $('moreForm').scrollIntoView({ block: 'start' }); }]; }
  function helpGameAnswer(g) {
    return { say: 'Yes, ' + g[2] + ' is on the Games page' + (g[3] ? ' (from ' + g[3] + ')' : '') + '. Search for it under More games and click it. It opens in a tab here.', btns: [helpLook(g[2])] };
  }
  /* One question, one answer. */
  function helpOne(text) {
    var q = helpWords(text).join(' '), kind = helpKind(q), m;
    if (!q) return null;
    helpNow = false;
    if (/^(hi|hey|hello|yo|sup|good (morning|evening|afternoon))( there| bro)?$/.test(q)) return { say: 'Hi! What do you need help with?', btns: [] };
    if (/^(thanks|thank you|thx|ty|ok|okay|cool|nice|great|got it|perfect)( so much| bro| a lot)?$/.test(q)) return { say: 'You\u2019re welcome. Ask me anything else about Simple Proxy.', btns: [] };
    if (/^(help|help me|how do i get help|i need help|what can you do|what can i ask|what do you do)$/.test(q)) return { say: 'I can answer questions about the settings, the games and the sites here, and show you where things are.\nI can also do things. Try:\n\u2022 \u201CMake it as private as possible\u201D\n\u2022 \u201COpen YouTube\u201D or \u201CMute this tab\u201D\n\u2022 \u201CThis page isn\u2019t working\u201D\nOther questions are fine too, like \u201CWhat is 15% of 80?\u201D', btns: [] };
    if (/^(no|nope|nah|no thanks|never ?mind|cancel)$/.test(q)) { helpDo = null; return { say: 'OK. Ask me anything else.', btns: [] }; }
    // "Yes" does what the last answer offered.
    if (/^(yes|yeah|yep|yea|sure|do it|yes please|yes do it|go ahead)$/.test(q)) { if (helpDo) { var d = helpDo; helpDo = null; d(); return { done: 1 }; } return { say: 'What should I help with? Tell me the setting, the game or the site.', btns: [] }; }
    helpDo = null;
    // Orders are carried out, questions are answered.
    look = helpPlaceSay(helpWords(helpPlain(text)).join(' ').replace(/\bwhats\b/g, 'what is')); if (look) return look;
    var order = HELP_VERB.test(helpWords(helpPlain(text)).join(' ')) && !/^(find|check) (out )?(if|how|why|where|what)\b/.test(q), forPage = helpForPage(helpWords(helpPlain(text)).join(' ')), set = HELP_SETS.filter(function (s) { return s[0].test(q); })[0], look, did;
    if (forPage === 2 && (!order || HELP_PAGEQ.sum.test(helpWords(helpPlain(text)).join(' ')))) return { say: 'Reading the page\u2026', btns: [], later: helpAskPage(text, 2) };
    if (pageOpenUnder() && helpIsPage(q) && !/\b(setting|settings|simple proxy)\b/.test(q)) return { say: 'Looking at the page\u2026', btns: [], later: helpPage() };
    if (set && !/\b(is|are|what)\b.*\bmode\b|^(what|where|which)\b/.test(q) && (order || /\b(make|set|faster|private|settings|stop|slow|best)\b/.test(q)) && !/\b(can i use|does|is)\b/.test(q)) { helpLast = null; return helpPlan(set[1], set[2], set[3]); }
    if (order && (did = helpSeveral(q, helpPlain(text)))) return did;
    look = helpLook2(q, kind, order); if (look) return look;
    if (order && (did = helpOrder(text))) return did;
    if (/^how (do|can) (i|you) use (this|it|sp|simple proxy|the app|this app|this site)$/.test(q)) return { say: 'Type a web address or search words in the box on the home screen and press Enter. The site opens in a tab here. The gamepad in the toolbar has the games, the four squares have the tools, and the gear has the settings.', btns: [['Show me the games', function () { openGames(); helpFlash($('gamesBtn')); }]] };
    // Small talk.
    did = helpSmall(text); if (did && did.plain) return { say: did.say, btns: [] };
    helpNow = order && !limitOff('settings');
    // "What does Alt+Z do"
    if ((m = /\balt\s*(?:\+|plus|and)?\s*([^\s?!]|left|right)(?=$|[\s?!.])/i.exec(text))) { var key = { left: 'ArrowLeft', right: 'ArrowRight' }[m[1].toLowerCase()] || m[1], a = keyAction(key), s = a && SHORTCUTS.filter(function (x) { return x[0] === a; })[0]; return { say: s ? kname(a) + ': ' + s[2] + '.' + (keysOn ? '' : ' Shortcuts are turned off right now.') : /^[1-9]$/.test(key) ? 'Alt+' + key + ' goes to tab ' + key + '.' : 'Alt+' + key.toUpperCase() + ' does nothing here.', btns: [['All shortcuts', function () { openSettings('keys'); }]] }; }
    // "How many games are there"
    if (/\bhow many games\b/.test(q)) return { say: 'There are ' + (PICKS.length + webGames().length + tinyGames().length + OWNER_GAMES.length).toLocaleString() + ' games on the Games page, and its search also finds the ones on Scratch.', btns: [['Show me', openGames]] };
    if (/\bhow many (settings|shortcuts|sites)\b/.test(q)) return { say: /shortcuts/.test(q) ? 'There are ' + SHORTCUTS.filter(function (s) { return keyWorks(s[0]); }).length + ' shortcuts, and you can change each one.' : /sites/.test(q) ? 'I know how well ' + SITE_CHECKS.list.length + ' sites work here, but you can open any site.' : 'There are about ' + document.querySelectorAll('.spanes .srow .what b').length + ' settings.', btns: [] };
    // "What is Roblox" isn't about whether it works here.
    var f = helpFind(text), top = f.got[0], site = helpSite(text), game = helpGame(text);
    if (site && !top && /^(what|who|whats|whos|when|where|how (old|big|many))\b/.test(q) && !/\b(work|works|open|opens|load|here|wrong|blocked)\b/.test(q)) return { say: HELP_UNRELATED, btns: [], no: 1 };
    // Only "it", "that" or a kind of question: still about the same thing.
    if (!f.asked.length && !site && !game && !(top && top.phrase > 1 && !(helpLast && /\b(it|that)\b/.test(q)))) {
      if (/\d/.test(q)) return { say: HELP_UNRELATED, btns: [], no: 1 };
      if (kind === 'safe' && !(helpLast && helpLast.x.safe)) { helpLast = helpTopic('Your privacy'); return { say: helpLast.x.safe, btns: [] }; }
      if (helpLast && (/\b(it|that|this|shortcut)\b/.test(q) || q.split(' ').length < 4)) return helpAnswer(helpLast, kind, text);
      return { say: 'What is it about? Tell me the setting, the game or the site.', btns: [] };
    }
    var own = top && top.noun;
    // A site that isn't a topic of its own, unless the question is really about a setting.
    if (site && !own && !(top && !top.t.x.gen && (top.phrase > 1 || top.t.phrases.indexOf(site.h.split('.').slice(-2)[0]) >= 0))) { helpLast = null; return helpSiteAnswer(site, kind); }
    if (game && !own && (game.left || /\b(play|games?|have|got)\b/.test(q)) && !(top && top.phrase && top.phrase >= game.words && !/\b(play|game)\b/.test(q)) && !(game.words === 1 && top && top.n > 11 && !/\b(play|game)\b/.test(q))) { helpLast = null; return helpGameAnswer(game.g); }
    // "Any racing games?"
    if ((m = /\b(?:any|some|have|are there|find|got|good|best|are)\b.*?\b([a-z]+) games?\b/.exec(q)) && HELP_STOP.indexOf(' ' + m[1] + ' ') < 0 && !own && !/^(free|online|new|more)$/.test(m[1])) { var found = findGames(m[1]).length; return { say: found ? 'Yes. ' + found.toLocaleString() + ' games on the Games page have \u201C' + m[1] + '\u201D in their name.' : 'I don\u2019t see any with \u201C' + m[1] + '\u201D in the name. The search on the Games page also looks on Scratch.', btns: [helpLook(m[1])] }; }
    if ((m = /\b(?:do you have|is there|have you got|can i play|play) (?:the game |a game called |the )?([a-z0-9 ]{3,40}?)(?: here| game| on here)?$/.exec(q)) && !own && f.share < 0.5) {
      var like = findGames(m[1]).length;
      if (like || /\b(play|game)\b/.test(q)) return { say: 'I don\u2019t see a game called exactly \u201C' + m[1].trim() + '\u201D' + (like ? ', but ' + plural(like, 'game has', 'games have') + ' it in the name.' : '. The search on the Games page also looks on Scratch.'), btns: [helpLook(m[1].trim())] };
    }
    var pad = ' ' + q + ' ', chosen = top && top.n >= 5 && helpChoices(top.t).some(function (c) { return pad.indexOf(' ' + helpWords(c.name).join(' ') + ' ') >= 0; });
    if (!top || !(top.noun || chosen || top.phrase > 1 && f.share >= 0.34 || top.phrase > 2 && f.share >= 0.25 || top.phrase > 3 || f.share > 0.5 && top.n >= 5)) { return { say: HELP_UNRELATED, btns: [], no: 1 }; }
    // Two topics are as likely: ask which one.
    var next = f.got[1];
    if (next && top.n < 11 && next.n > top.n * 0.93 && top.phrase < 2) {
      return { say: 'Which one do you mean?', btns: f.got.slice(0, 3).filter(function (x) { return x.n > top.n * 0.8; }).map(function (x) { return [x.t.name, function () { helpAsk(x.t.name, x.t, kind); }]; }) };
    }
    helpLast = top.t;
    if (kind === 'state' && top.t.name === 'VPN') return { say: 'The VPN is ' + (vpn.on ? 'on' : 'off') + ' right now.', btns: [helpRun(top.t), helpShow(top.t)] };
    var bare = helpWords(helpPlain(text)).join(' ');
    if (order && /\boff$/.test(bare)) kind = 'off'; else if (order && /^(make|set|put) .* on$/.test(bare)) kind = 'on';
    did = helpAnswer(top.t, kind, text); if (!did.done) { did.about = [top.t, kind]; did.weak = f.share < 0.67 && !top.noun; }
    return did;
  }
  // Two questions in one message get two answers.
  function helpReply(text) {
    var parts = text.split(/\?+\s+|[.!]\s+(?=[A-Za-z])|\s+(?:and|also)\s+(?=(?:how|what|where|why|can|is|does|do|should|turn|change|which)\b)/i).map(function (x) { return x.trim(); }).filter(function (x) { return helpWords(x).length > 1; });
    if (parts.length < 2 || helpSeveral(helpWords(helpPlain(text)).join(' '), helpPlain(text))) return [helpOne(text)].filter(Boolean);
    return parts.slice(0, 3).map(function (x) { var a = helpOne(x); if (a) a.asked = x; return a; }).filter(Boolean);
  }

  /* ---- the window ---- */
  function helpLine(cls, text) { var d = document.createElement('div'); d.className = 'hm ' + cls; d.textContent = text; $('helpLog').appendChild(d); helpDown(); return d; }
  function helpDown() { var l = $('helpLog'); l.scrollTop = l.scrollHeight; }
  function helpButton(label, go) { var b = document.createElement('button'); b.type = 'button'; b.className = 'ghost'; b.textContent = label; b.addEventListener('click', go); return b; }
  function helpSay(text, btns, asked) {
    text = helpKeys(text);
    var d = helpLine('bot', text), row = document.createElement('div'); row.className = 'hb';
    (btns || []).forEach(function (b) { row.appendChild(helpButton(b[0], b[1])); });
    if (asked) { var w = helpButton('Something wrong?', function () { w.disabled = true; helpReport(asked, text, d, function () { w.disabled = false; }); }); w.className = 'hwrong'; row.appendChild(w); }
    if (row.childNodes.length) $('helpLog').appendChild(row);
    helpDown(); return d;
  }
  // t: a topic that was picked with a button.
  function helpAsk(text, t, kind) {
    text = String(text).trim().slice(0, 300); if (!text) return;
    helpLine('me', text); helpTurn++;
    var out; if (t) { helpLast = t; out = [helpAnswer(t, kind || 'what', text)]; } else out = helpReply(text);
    if (!out.length) out = [{ say: 'Write your question in words, and I\u2019ll try to help.', btns: [] }];
    out.forEach(function (a) {
      if (a.done) return;
      // About something else: say so, and answer it anyway.
      if (a.no) a = helpElse(a.asked || text);
      // Only loosely about a setting: the page may be meant.
      else if (out.length === 1 && !t && helpMaybePage(a, text)) { var usual = a; a = { say: 'Looking on the page\u2026', btns: [], later: helpAskPage(text, 1, function () { return usual; }, true) }; }
      var b = a.btns[0], turn = helpTurn;
      if (a.yes) helpDo = a.yes; else if (b && /^(Do it for me|Turn it on|Turn it off|Clear it for me|Open it)$/.test(b[0])) helpDo = b[1];
      if (!a.later) { helpSay(a.say, a.btns, text); if (a.about && out.length === 1) helpChips(helpNext(a.about[0], a.about[1])); return; }
      // Looked up: the line changes to the answer once it's there.
      var line = helpLine('bot wait', a.say);
      a.later.catch(function () { return { say: 'That didn\u2019t work. Try again in a moment.', btns: [] }; }).then(function (r) {
        var next = line.nextSibling; helpSay(r.say, r.btns, text);
        // Asked something else meanwhile: the answer goes under its own question.
        if (next) { var l = $('helpLog'), row = l.lastChild, d = row.classList.contains('hb') ? row.previousSibling : row; l.insertBefore(d, next); if (row !== d) l.insertBefore(row, next); }
        line.remove(); if (turn === helpTurn) helpDown();
      });
    });
  }
  // No topic for it: the open page may know it, and then the rest.
  function helpElse(text) {
    var small = helpSmall(text), sure = helpForPage(helpWords(helpPlain(text)).join(' ')) || (helpPageOn && pageOpenUnder() && !/\b(simple ?proxy|sp|settings?|shortcuts?|relay|vpn)\b/i.test(text) ? 1 : 0), next = function () {
      return helpIsSp(text) ? { say: 'I don\u2019t have an answer for that about Simple Proxy. Try other words, or press \u201CSomething wrong?\u201D to tell the owner what\u2019s missing.', btns: [] } : helpOther(text);
    };
    return sure && (!small || small.shut) && !HELP_VERB.test(helpWords(helpPlain(text)).join(' ')) ? { say: 'Looking on the page\u2026', btns: [], later: helpAskPage(text, sure, next) } : next();
  }
  // Is it about Simple Proxy, even when there's no answer for it?
  function helpIsSp(s) { return /\b(simple ?proxy|sp|proxy|settings?|this (app|site|website|program|thing)|shortcuts?|relay|vpn)\b/i.test(s); }
  function helpChips(list) {
    if (!list.length) return;
    var row = document.createElement('div'); row.className = 'hb hnext';
    list.forEach(function (q) { row.appendChild(helpButton(q, function () { row.remove(); helpAsk(q); })); });
    $('helpLog').appendChild(row); helpDown();
  }
  // The wrong parts are marked by clicking them, and go to the owner with the question.
  function helpReport(asked, text, after, done) {
    var box = document.createElement('div'); box.className = 'hr';
    var p = document.createElement('p'); p.textContent = 'Click what\u2019s wrong to highlight it:'; box.appendChild(p);
    var say = document.createElement('div'); say.className = 'hs'; box.appendChild(say);
    (text.match(/[^.!?]+[.!?]*(?:\s+|$)/g) || [text]).forEach(function (s) {
      var b = document.createElement('button'); b.type = 'button'; b.textContent = s.trim(); b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', function () { var on = b.classList.toggle('on'); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }); say.appendChild(b);
    });
    var ta = document.createElement('textarea'); ta.className = 'sugg'; ta.maxLength = 600; ta.placeholder = 'What should it say? (You can leave this empty.)'; ta.setAttribute('aria-label', 'What should it say?'); box.appendChild(ta);
    var note = document.createElement('p'); note.className = 'hn'; note.textContent = 'Sends your question, this answer and what you write. No passwords, please.'; box.appendChild(note);
    var row = document.createElement('div'); row.className = 'hb'; box.appendChild(row);
    var id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    var send = helpButton('Send to the owner', function () {
      if (limitOff('suggest')) { note.textContent = limitOff('suggest'); return; }
      var bad = [].filter.call(say.children, function (b) { return b.classList.contains('on'); }).map(function (b) { return b.textContent; }), more = ta.value.trim();
      if (!bad.length && !more) { note.textContent = 'Highlight a part, or write what\u2019s wrong.'; return; }
      var list = []; [server].concat(typeof SERVERS !== 'undefined' ? SERVERS : []).forEach(function (u) { if (u && list.indexOf(u) < 0) list.push(u); });
      if (!list.length) { note.textContent = 'This copy has no server to send it to.'; return; }
      var body = JSON.stringify({ id: id, app: 'sp', from: 'Help chat', text: 'Wrong answer in the help chat\nQuestion: ' + asked + '\nAnswer: ' + text + (bad.length ? '\nWrong part: ' + bad.join(' / ') : '') + (more ? '\nThey say: ' + more : '') });
      send.disabled = true; note.textContent = 'Sending\u2026';
      Promise.all(list.map(function (u) { return suggestTo(u, body); })).then(function (rs) {
        if (rs.some(function (r) { return r.status === 200; })) { box.remove(); helpLine('bot', 'Sent. Thank you! The owner will see what was wrong.'); return; }
        var busy = rs.filter(function (r) { return r.status === 429 || r.status === 400 || r.status === 403; })[0];
        send.disabled = false; note.textContent = busy && busy.text ? busy.text : 'Couldn\u2019t send it: the server isn\u2019t answering. Try again in a minute.';
      });
    });
    send.className = '';
    row.appendChild(send); row.appendChild(helpButton('Cancel', function () { box.remove(); done(); }));
    var at = after.nextElementSibling && after.nextElementSibling.classList.contains('hb') ? after.nextElementSibling : after;
    at.parentNode.insertBefore(box, at.nextSibling); box.scrollIntoView({ block: 'nearest' });
  }
  function openHelp() {
    if (!configured) return;
    if (helpOpen) { if (hwin.min) helpSize('min'); return; }
    helpOpen = true; $('helpBox').hidden = false; $('helpBox').classList.remove('aside'); drawHelpBtn();
    if (!$('helpLog').childNodes.length) {
      helpSay('What do you need help with?', ['How do I make it dark?', 'Make it faster', 'What can you do?'].map(function (q) { return [q, function () { helpAsk(q); }]; }));
    }
    helpWhereWas = ''; drawHelpWhere(); if (!helpWhereTimer) helpWhereTimer = setInterval(drawHelpWhere, 600); helpPlace();
    $('helpIn').focus();
  }
  function closeHelp() { if (!helpOpen) return; helpOpen = false; hwin.min = false; $('helpBox').hidden = true; drawHelpBtn(); drawHelpWhere(); }
  $('helpBtn').addEventListener('click', function () { if (helpOpen) closeHelp(); else openHelp(); });
  $('helpClose').addEventListener('click', closeHelp);
  $('helpForm').addEventListener('submit', function (e) { e.preventDefault(); var i = $('helpIn'), q = i.value; i.value = ''; helpAsk(q); i.focus(); });
  $('helpBox').addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeHelp(); } });

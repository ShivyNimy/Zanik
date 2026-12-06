# ⚡ Zanik — Beast Browser

A **complete browser, file hub and account manager in one ultra-light web app**.
Zero dependencies, zero build step. One HTML file, one CSS, one JS — works on every
device, offline, and looks exactly how you want it to.

### 🔗 Live: **https://zanik.vercel.app**

![stack](https://img.shields.io/badge/stack-HTML%20%2B%20CSS%20%2B%20vanilla%20JS-4f8cff)
![size](https://img.shields.io/badge/shell-%3C120%20KB%20gzipped-10b981)
![offline](https://img.shields.io/badge/offline-ready-8b5cf6)

---

## ✨ What it does

### 🧭 Browser core
- Multi-tab browsing (new / close / switch, middle‑click to close)
- Back / forward / reload / home per tab
- **Omnibox** with live suggestions — URLs, history, bookmarks, search
- Smart input: `github.com` → site, anything else → search
- **Native page rendering in the apps** — the `.exe` and `.apk` put a real browser
  engine behind Zanik's chrome (Electron `WebContentsView` / Android `WebView`),
  so YouTube, webmail, logins and video load natively with **independent tabs**.
  No iframes anywhere: in the plain web build a site opens top-level and Zanik
  says so honestly. Engine quick‑switcher, find bar, zoom, print, reader mode.
- **Zen mode**, **split view**, **incognito tab**, bookmarks bar
- Keyboard shortcuts (`?` shows the cheat sheet)

### 🔍 Search & data (metasearch coverage)
- Sources: *web · fastest*, *web · broad*, *web · private*, *web · independent*,
  *encyclopaedia* — switchable, and **never shown by provider name or logo**
- **Instant answers computed locally**: math (`2^10`, `sqrt(9)`, `15% of 240`),
  unit & temperature conversion (`100 c to f`), currency, time in any city
- Live **weather + 4‑day forecast** for any city, dictionary definitions
- Wikipedia results with thumbnails, cached for offline re‑visits
- Trending searches, the **Zanik app grid**, markets ticker, HN headlines
- **Explore** directory — **150+ apps/sites** across 15 categories (search + filter)

### 📁 Files — "all of the files for browser"
- Upload anything (multi‑select, drag & drop, or whole device folder via File System Access)
- Real binary storage in **IndexedDB** (GBs, not localStorage)
- Folders, rename, delete, sort, grid/list, search
- Inline **preview**: images, video, audio, PDF, text/code
- Blob download, download history, storage meter

### 👤 Accounts — every provider
- **Zanik**, Microsoft, Apple, GitHub, Facebook, X, Yahoo, Amazon, Email (IMAP), Custom
- Multiple profiles, quick switch from the chrome chip, sign‑out
- Avatars, active badge, per‑profile greeting on home

### 🎨 Customize everything
- **10 theme presets** + any accent colour
- **8 wallpapers** or upload your own
- Light / Dark / Auto, compact / comfortable density, font scale 13→20 px
- Toggle **each widget** independently
- **Custom CSS** editor, custom greeting, custom shortcuts
- Export / import full config as JSON, one‑click reset

### ⚙️ Settings & privacy
- Tracker shield, history toggle, sync flag, cookies, data saver, animations
- Language & region, notification prefs
- Storage usage readout, clear‑all‑data
- Incognito pauses history

### 📱 Every device, as light as possible
- Responsive from 320 px phones to ultrawide (mobile bottom nav, no desktop chrome waste)
- No framework, no fonts downloaded, no images in the shell — system fonts + CSS gradients
- Service worker: app shell cached, **works fully offline**
- Installable **PWA** (manifest, maskable icons, shortcuts)
- `prefers-reduced-motion` respected, data‑saver mode

---

## 📦 Download the apps (real builds)

| You want… | Grab this | Size |
|---|---|---|
| **Android app** | [`downloads/android/Zanik-1.0.0-android.apk`](downloads/android/Zanik-1.0.0-android.apk) | 3.2 MB |
| **Windows app (.exe)** | [`downloads/desktop/Zanik-Portable-1.0.0.exe`](downloads/desktop/Zanik-Portable-1.0.0.exe) | 70.6 MB |
| **Run anywhere, no install** | [`Zanik.html`](Zanik.html) — the entire browser in one file | 144 KB |
| **Nothing to download** | https://zanik.vercel.app (install as PWA) | — |

Nicely presented at **https://zanik.vercel.app/downloads** — it detects your device and
offers the right build.

* **APK** — native Android shell (`android/`, Java + WebView) around the same browser engine. Gradle build, debug-signed, opens links, file picker, back-button, rotation-safe, edge-to-edge dark.
* **EXE** — Electron shell (`desktop/`) bundling the browser for offline use. Portable single exe, no installer or admin rights.
* **Zanik.html** — `node tools/build-single-file.mjs` inlines the CSS, JS and icon so one file carries the whole app. Works from a USB stick.
* **Source** for both native shells lives in this repo; CI rebuilds all packages on every push.

## 🚀 Run it

```bash
# any static server
python3 -m http.server 8080
# or
npx serve .
```

Open <http://localhost:8080>. That's it — no install, no build.

### Deploy to Vercel

```bash
npm i -g vercel
vercel --prod
```

`vercel.json` is included: clean URLs, immutable asset caching, PWA headers.
Or import the repo at [vercel.com/new](https://vercel.com/new) — zero config needed.

---

## 🗂 Project map

| File | Purpose |
|---|---|
| `index.html` | All 12 screens (home, files, accounts, explore, customize…), ~20 KB |
| `style.css` | Design system, 10 themes, responsive & font‑scale rules |
| `app.js` | Zanik chrome: tabs, omnibox, engine bridge, files, accounts, widgets, PWA |
| `desktop/main.js` | Real desktop browser: one Chromium `WebContentsView` per tab |
| `desktop/preload.cjs` | The only bridge between Zanik's UI and the engine |
| `android/…/MainActivity.java` | Android shell: one `WebView` per tab, bridge, downloads |
| `android/…/TabWebView.java` | A single independent tab's real page surface |
| `android/…/assets/engine.js` | Maps the engine API onto the Android shell |
| `sw.js` | Offline-first service worker |
| `manifest.json` | PWA manifest (installable app) |
| `icon.svg`, `icon-192.png`, `icon-512.png` | App icons (the Z mark) |
| `assets/zanik-mark.svg`, `assets/zanik-wordmark.svg` | Brand mark + lockup |
| `assets/fonts/` | Bundled Zanik Sans (offline `@font-face`) |
| `vercel.json` | Deployment config |
| `downloads.html` | Device-aware download hub |
| `Zanik.html` | Single-file build (the whole browser) |
| `tools/build-single-file.mjs` | Builds `Zanik.html` from the source files |
| `android/` | Native Android app (Gradle, Java, WebView) |
| `desktop/` | Native desktop app (Electron) |
| `downloads/` | **Built packages: .apk, .exe, .html** |
| `.github/workflows/build.yml` | CI that builds and publishes the packages |

All data lives **on the device**: settings/bookmarks/accounts in `localStorage`,
file binaries in **IndexedDB**. Nothing is uploaded anywhere.

---

## 🔐 About "real" account login

The account flow is a local profile system so the app stays zero‑dependency and
privacy‑first. To attach live Zanik/Microsoft OAuth in production, drop in the
provider SDK and replace the form handler in `openAccountModal()` — the profile
shape (`{id,name,email,provider}`) is already ready for a token exchange.

## 🌐 How pages are rendered (no iframes)

A web page is only ever allowed to embed another site in an `<iframe>`, and
YouTube and most of the web refuse that with `X-Frame-Options`/CSP.
So Zanik does not try: **the iframe renderer is gone.**

| Build | Renderer |
|---|---|
| `Zanik.exe` (desktop) | Electron `WebContentsView` — full Chromium, **one per tab** |
| `Zanik.apk` (Android) | Android System `WebView` — Chromium, **one per tab** |
| `Zanik.html` / web | the real site in a **top-level window** — every search result and address-bar URL opens it on the spot; Zanik says so plainly |

**Want YouTube, your inbox, logins and video?** Use the `.exe` or `.apk`.
Opening a browser tab is the one place no website on earth can render another
site — that limit is the browser's, not Zanik's.

The apps keep Zanik's entire UI — sidebar, tabs, themes, animations — and paint
the page in the native surface below the omnibox. The home screen is deliberately
bare (one search bar, three actions, your shortcuts); everything else lives on
its own sidebar page.

**The page gets the window.** In the app builds the toolbar tucks away, so the
site is framed only by a slim Zanik strip (mark · lock · address). Tap the strip,
press `Ctrl/⌘+L` or `Ctrl+T` to bring the toolbar back; `Esc` or navigating tucks
it again. Every change is pushed to the engine, so the page is re-measured to the
pixel — no gutters, no dead bands.

**Real metasearch in the web build.** One query fans out — concurrently — to
DuckDuckGo instant answers, the Wikipedia text API, Openverse (open-licence
images), the Internet Archive, Wikidata entities and Wikipedia in several
languages. Results are merged, de-duplicated and ranked by a small relevance
model with a per-source cap, so no single site can own the page. Each card shows
the source type and the real host, and a right rail carries the one-click
videos / images / news / map / Reddit / GitHub actions. Every request is a plain
CORS fetch — no proxy, no key, no server. A dead source just disappears from the
fan-out.

Inside the app builds, \`searchWeb\` uses the real engine instead: the query goes
straight to the configured search provider in the native view, exactly like a
desktop browser.

**It is always Zanik.** Whatever source actually answers a search, the interface
never borrows its name or logo: the omnibox says “Search Zanik”, results are
labelled “Zanik result” with Zanik's mark, answers are “⚡ Zanik answer”, and the
source picker reads *Web · fastest / broad / private / independent* rather than a
provider brand.

Tabs are
independent: each has its own engine view, history and scroll position, so
switching, Back/Forward, Reload, Home, Find, Zoom, Print and downloads all
behave like a desktop browser.

Run the desktop browser from source:

```bash
cd desktop && npm install && npm start      # needs network for Electron once
```

---

Built to be a beast. 🦁

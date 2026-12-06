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
- In‑app web view, "open in new tab" fallback, engine quick‑switcher
- **Zen mode**, **split view**, **incognito tab**, bookmarks bar
- Keyboard shortcuts (`?` shows the cheat sheet)

### 🔍 Search & data (Google‑grade coverage)
- Engines: **Google, Bing, DuckDuckGo, Brave, Wikipedia** — switchable
- **Instant answers computed locally**: math (`2^10`, `sqrt(9)`, `15% of 240`),
  unit & temperature conversion (`100 c to f`), currency, time in any city
- Live **weather + 4‑day forecast** for any city, dictionary definitions
- Wikipedia results with thumbnails, cached for offline re‑visits
- Trending searches, Google services grid, markets ticker, HN headlines
- **Explore** directory — **150+ apps/sites** across 15 categories (search + filter)

### 📁 Files — "all of the files for browser"
- Upload anything (multi‑select, drag & drop, or whole device folder via File System Access)
- Real binary storage in **IndexedDB** (GBs, not localStorage)
- Folders, rename, delete, sort, grid/list, search
- Inline **preview**: images, video, audio, PDF, text/code
- Blob download, download history, storage meter

### 👤 Accounts — every provider
- **Google, Microsoft, Apple, GitHub, Facebook, X, Yahoo, Amazon, Email (IMAP), Custom**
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
| `app.js` | Browser engine, IndexedDB files, accounts, widgets, search, PWA |
| `sw.js` | Offline-first service worker |
| `manifest.json` | PWA manifest (installable app) |
| `icon.svg`, `icon-192.png`, `icon-512.png` | App icons |
| `vercel.json` | Deployment config |

All data lives **on the device**: settings/bookmarks/accounts in `localStorage`,
file binaries in **IndexedDB**. Nothing is uploaded anywhere.

---

## 🔐 About "real" account login

The account flow is a local profile system so the app stays zero‑dependency and
privacy‑first. To attach live Google/Microsoft OAuth in production, drop in the
provider SDK and replace the form handler in `openAccountModal()` — the profile
shape (`{id,name,email,provider}`) is already ready for a token exchange.

## 🌐 Note on embedding sites

Browsers forbid iframing sites like Google/YouTube (`X-Frame-Options`). Zanik
detects these and offers a one‑tap "open site" instead; history, tabs and the
engine switcher still work. Same‑origin and embed‑friendly sites render inline.

---

Built to be a beast. 🦁

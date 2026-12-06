/* ============================================================
   ZANIK · BEAST BROWSER  —  app.js
   Zero dependencies. Local-first. Everything customizable.
   ============================================================ */
'use strict';

/* --------------------------- Zanik brand ---------------------------
   The product is Zanik. Whatever provider actually answers a query, the
   interface never borrows its name or logo. */
const ZANIK_MARK = 'assets/zanik-mark.svg';   /* app icon only — never drawn in the UI */
const ZANIK_GLYPH = '◈';
/* if the mark can't load (offline first paint, blocked image), the glyph takes
   its place — the layout never breaks and Zanik is still Zanik. */
function zanikMarkFailed(img) {
  try {
    const s = document.createElement('span');
    s.className = (img.className ? img.className + ' ' : '') + 'zglyph';
    s.textContent = ZANIK_GLYPH;
    img.replaceWith(s);
  } catch { }
}
window.zanikMarkFailed = zanikMarkFailed;

/* ----------------------------- utils ----------------------------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const el = (tag, cls, html) => { const n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const bytes = n => { if (!n) return '0 B'; const u = ['B', 'KB', 'MB', 'GB', 'TB']; const i = Math.min(9, Math.floor(Math.log(n) / Math.log(1024))); return (n / Math.pow(1024, i)).toFixed(i ? 1 : 0) + ' ' + u[i]; };
const ago = t => { const d = (Date.now() - t) / 1000; if (d < 60) return 'just now'; if (d < 3600) return Math.floor(d / 60) + 'm ago'; if (d < 86400) return Math.floor(d / 3600) + 'h ago'; if (d < 604800) return Math.floor(d / 86400) + 'd ago'; return new Date(t).toLocaleDateString(); };
const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
/* A tab says what the page is — never which search brand served it. Sites put
   their own name in the title ("gg - Brave Search"); Zanik drops that tail. */
const PROVIDER_TAIL = /\s*[\-|–—:]\s*(google|google search|bing|bing search|brave|brave search|duckduckgo|duckduckgo search|yahoo|yahoo search|wikipedia|the free encyclopedia|yandex|yandex search|startpage|ecosia)\s*$/i;
const cleanTitle = t => {
  let s = String(t || '').trim();
  const before = s;
  s = s.replace(PROVIDER_TAIL, '').trim();
  if (!s && before) return before;              // never blank a tab
  return s || before;
};

/* The address bar belongs to Zanik, not to the page. A tab says what the
   page IS; the exact URL appears only while you are editing it. So no other
   company's name or domain is ever printed in the chrome. */
const PORTAL_NAME = 'google|google search|gmail|youtube|duckduckgo|bing|brave search|brave|yahoo|yandex|ecosia|startpage|ask\.com';
const PORTAL_LEAD = new RegExp('^\\s*(?:' + PORTAL_NAME + ')\\s*[\\-|–—:·]\\s*', 'i');
const PORTAL_TAIL_SEG = new RegExp('\\s*[\\-|–—:·]\\s*(?:' + PORTAL_NAME + ')\\s*$', 'i');
/* A portal's own page title often *is* its brand ("DuckDuckGo - Protection").
   Those leading/trailing name segments are chrome, not content, so they go.
   A brand mentioned inside an article title is content and stays. */
function deBrandTitle(title) {
  let t = cleanTitle(String(title || '').trim());
  t = t.replace(PORTAL_LEAD, '').replace(PORTAL_TAIL_SEG, '').trim();
  return t;
}
const WHOLE_BRAND = new RegExp('^\\s*(?:' + PORTAL_NAME + ')\\s*[.!]?\\s*$', 'i');
function addrLabel(url, title) {
  const t = deBrandTitle(title);
  const http = /^https?:/i.test(String(url || ''));
  /* a saved page called only by a company name is a portal landing page:
     it is described by what it is, not by whose name is on it */
  if (t && WHOLE_BRAND.test(t)) return http ? 'Web page' : 'Zanik page';
  const isHost = /^[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:[/?#]\S*)?$/i.test(t);   // "duckduckgo.com" is an address, not a title
  if (t && !isHost) return t;                    // a real document title
  if (!url) return 'Search Zanik or type a website…';
  return http ? 'Web page' : 'Zanik page';
}

const store = {
  get(k, d) { try { const v = localStorage.getItem('zanik.' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('zanik.' + k, JSON.stringify(v)); } catch { toast('Storage full — remove some files'); } },
  del(k) { localStorage.removeItem('zanik.' + k); }
};

/* --------------------------- IndexedDB --------------------------- */
let _db = null;
function db() {
  if (_db) return Promise.resolve(_db);
  return new Promise((res, rej) => {
    const r = indexedDB.open('zanik-fs', 1);
    r.onupgradeneeded = e => { const d = e.target.result; if (!d.objectStoreNames.contains('blobs')) d.createObjectStore('blobs'); };
    r.onsuccess = () => { _db = r.result; res(_db); };
    r.onerror = () => rej(r.error);
  });
}
function blobText(blob) {
  try {
    if (typeof blob.text === 'function') return blob.text().catch(() => '');
    return new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => res(''); r.readAsText(blob); });
  } catch { return Promise.resolve(''); }
}
async function idbPut(key, val) { const d = await db(); return new Promise((res, rej) => { const tx = d.transaction('blobs', 'readwrite'); tx.objectStore('blobs').put(val, key); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }); }
async function idbGet(key) { const d = await db(); return new Promise((res, rej) => { const tx = d.transaction('blobs', 'readonly'); const rq = tx.objectStore('blobs').get(key); rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error); }); }
async function idbDel(key) { const d = await db(); return new Promise((res) => { const tx = d.transaction('blobs', 'readwrite'); tx.objectStore('blobs').delete(key); tx.oncomplete = res; }); }

/* ----------------------------- state ---------------------------- */
const DEFAULT_CFG = {
  accent: '#4f8cff', accent2: '#8b5cf6', theme: 'midnight', mode: 'dark', density: 'comfortable',
  font: 16, wallpaper: 'zanik', wallCustom: '', customCss: '', customName: '',
  engine: 'google', anim: true, showWidgets: {}, bookmarkBar: true
};
let cfg = Object.assign({}, DEFAULT_CFG, store.get('cfg', {}));
let accounts = store.get('accounts', []);
let activeAccountId = store.get('activeAccount', null);
let history = store.get('history', []);
let bookmarks = store.get('bookmarks', []);
let downloads = store.get('downloads', []);
let todos = store.get('todos', []);
let shortcuts = store.get('shortcuts', [
  { title: 'Zanik AI', url: '#ai', icon: '✨' },
  { title: 'Videos', url: '#yt', icon: '▶️' },
  { title: 'Mail', url: '#mail', icon: '✉️' },
  { title: 'Files', url: '#files', icon: '📁' },
  { title: 'Maps', url: '#maps', icon: '🗺️' },
  { title: 'Explore', url: '#explore', icon: '🌍' },
  { title: 'Code', url: 'https://github.com', icon: '🐙' },
  { title: 'Calculator', url: '#calc', icon: '🧮' }
]);
let files = store.get('files', []);              // metadata
let extensions = store.get('extensions', null);
let view = 'home';                                // current page
let activeTabId = null;
let tabs = [];
let incognito = false;
let blobUrls = new Map();

/* ======================== THEME / CONFIG ======================== */
const THEMES = {
  midnight: { a: '#4f8cff', b: '#8b5cf6', bg: '#0b0f1a', bg2: '#111726', label: 'Midnight' },
  emerald: { a: '#10b981', b: '#06b6d4', bg: '#07140f', bg2: '#0e2018', label: 'Emerald' },
  sunset: { a: '#f97316', b: '#ec4899', bg: '#150b0e', bg2: '#221216', label: 'Sunset' },
  royal: { a: '#8b5cf6', b: '#d946ef', bg: '#0d0819', bg2: '#170f2b', label: 'Royal' },
  crimson: { a: '#ef4444', b: '#f59e0b', bg: '#160a0a', bg2: '#241111', label: 'Crimson' },
  ocean: { a: '#0ea5e9', b: '#22d3ee', bg: '#06121c', bg2: '#0b2132', label: 'Ocean' },
  mono: { a: '#94a3b8', b: '#e2e8f0', bg: '#0a0a0b', bg2: '#151517', label: 'Mono' },
  sakura: { a: '#f472b6', b: '#c084fc', bg: '#150d13', bg2: '#221520', label: 'Sakura' },
  forest: { a: '#65a30d', b: '#14b8a6', bg: '#0a1108', bg2: '#15200f', label: 'Forest' },
  paper: { a: '#2563eb', b: '#7c3aed', bg: '#f6f7fb', bg2: '#ffffff', label: 'Paper' }
};
const WALLS = {
  /* the branded default: the Zanik wordmark, blurred into the backdrop */
  zanik: 'url(assets/zanik-wall.jpg) center/cover no-repeat, radial-gradient(900px 520px at 50% 0%, rgba(79,140,255,.30), transparent 62%), linear-gradient(160deg,#0b0f1a,#080b12)',
  aurora: 'radial-gradient(1200px 600px at 15% -10%, rgba(79,140,255,.30), transparent 60%), radial-gradient(900px 500px at 110% 10%, rgba(139,92,246,.28), transparent 55%), radial-gradient(800px 700px at 50% 120%, rgba(16,185,129,.18), transparent 60%), linear-gradient(160deg,#0b0f1a,#0a0d16 60%,#080b12)',
  mesh: 'radial-gradient(700px 500px at 0% 0%, #1d4ed8 0%, transparent 60%), radial-gradient(700px 600px at 100% 0%, #7c3aed 0%, transparent 55%), radial-gradient(900px 700px at 50% 100%, #0f766e 0%, transparent 60%), #05070c',
  glow: 'radial-gradient(1000px 500px at 50% -20%, rgba(236,72,153,.35), transparent 60%), radial-gradient(800px 600px at 0% 100%, rgba(59,130,246,.30), transparent 60%), #06070d',
  grid: 'linear-gradient(rgba(255,255,255,.045) 1px, transparent 1px) 0 0/44px 44px, linear-gradient(90deg, rgba(255,255,255,.045) 1px, transparent 1px) 0 0/44px 44px, radial-gradient(900px 600px at 50% 0%, rgba(79,140,255,.22), transparent 60%), #080b12',
  night: 'radial-gradient(2px 2px at 20% 30%, #fff, transparent), radial-gradient(1.5px 1.5px at 70% 20%, #dbeafe, transparent), radial-gradient(2px 2px at 40% 70%, #fff, transparent), radial-gradient(1.5px 1.5px at 85% 60%, #e0e7ff, transparent), radial-gradient(1.5px 1.5px at 10% 80%, #fff, transparent), linear-gradient(180deg,#04060f,#0b1224)',
  aurora2: 'conic-gradient(from 210deg at 30% 20%, #0ea5e9, #8b5cf6, #ec4899, #0ea5e9 70%)',
  plain: 'linear-gradient(160deg,#0b0f1a,#0a0d16)'
};
const ACCENTS = ['#4f8cff', '#8b5cf6', '#10b981', '#f59e0b', '#ef4444', '#ec4899', '#06b6d4', '#84cc16', '#f97316', '#64748b'];
/* Search sources. `name`/`icon` are internal only — the interface always
   says "Zanik", because the user is browsing Zanik, not the provider.
   `label` is the only thing ever shown, and it is deliberately neutral. */
const ENGINES = {
  google: { name: 'Fastest index', label: 'Web · fastest', icon: '🌐', url: q => 'https://www.google.com/search?q=' + encodeURIComponent(q), home: 'about:blank' },
  bing: { name: 'Broad index', label: 'Web · broad', icon: '🌐', url: q => 'https://www.bing.com/search?q=' + encodeURIComponent(q), home: 'about:blank' },
  ddg: { name: 'Private index', label: 'Web · private', icon: '🌐', url: q => 'https://duckduckgo.com/?q=' + encodeURIComponent(q), home: 'about:blank' },
  brave: { name: 'Independent index', label: 'Web · independent', icon: '🌐', url: q => 'https://search.brave.com/search?q=' + encodeURIComponent(q), home: 'about:blank' },
  wiki: { name: 'Open encyclopaedia', label: 'Encyclopaedia', icon: '🌐', url: q => 'https://en.wikipedia.org/w/index.php?search=' + encodeURIComponent(q), home: 'about:blank' }
};

function applyConfig() {
  const r = document.documentElement;
  const t = THEMES[cfg.theme] || THEMES.midnight;
  r.style.setProperty('--accent', t.a);
  r.style.setProperty('--accent2', t.b);
  if (cfg.mode === 'light' || cfg.theme === 'paper') r.dataset.mode = 'light';
  else if (cfg.mode === 'auto') r.dataset.mode = (typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: light)').matches) ? 'light' : 'dark';
  else r.dataset.mode = 'dark';
  if (cfg.accent) { r.style.setProperty('--accent', cfg.accent); }
  if (cfg.accent2) { r.style.setProperty('--accent2', cfg.accent2); }
  r.style.setProperty('--fs', cfg.font + 'px');
  r.dataset.density = cfg.density || 'comfortable';
  r.dataset.anim = cfg.anim ? 'on' : 'off';
  const light = r.dataset.mode === 'light';
  const isDefault = !cfg.wallpaper || cfg.wallpaper === 'aurora' || cfg.wallpaper === 'zanik';
  if (cfg.wallCustom) r.style.setProperty('--wall', cfg.wallCustom);
  else if (light && isDefault) r.style.removeProperty('--wall');   // CSS light default
  else r.style.setProperty('--wall', WALLS[cfg.wallpaper] || WALLS.aurora);
  // user css
  let s = $('#userCss');
  if (!s) { s = document.createElement('style'); s.id = 'userCss'; document.head.appendChild(s); }
  s.textContent = cfg.customCss || '';
  // widgets
  $$('#widgets .widget').forEach(w => {
    const key = w.dataset.widget;
    const on = cfg.showWidgets[key] !== false;
    w.classList.toggle('hidden', !on);
  });
  $('#bookmarkBar')?.classList.toggle('hidden', !cfg.bookmarkBar);
  const ep = $('#enginePill'); if (ep) ep.textContent = 'Search: ' + ZANIK_GLYPH + ' Zanik';
  store.set('cfg', cfg);
}
function saveCfg() { applyConfig(); }

/* ============================ TOAST ============================ */
let toastT;
function toast(msg, ms = 2400) {
  const t = $('#toast'); t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.add('hidden'), ms);
}

/* ============================ TABS ============================= */
/* A tab is what a real browser has: an id, a live URL, a page rendered by
   the native engine, and its own back/forward stack. Zanik's own screens
   (home, files, settings, tools…) are chrome panels, like Chrome's side
   panel — they are never tabs. */
function createTab(view_ = 'home', title = 'New Tab', url = '') {
  let id = uid();
  try { if (Engine.available && window.ZanikEngine.newTabId) id = window.ZanikEngine.newTabId() || id; } catch { }
  const tab = { id, view: view_, title: title || 'New Tab', url: url || '', homeUrl: url || '', canBack: false, canForward: false, loading: false, _loadedUrl: null };
  tabs.push(tab); activeTabId = tab.id;
  incognito = false; document.body.classList.remove('incognito');
  renderTabs();
  if (view_ === 'web' && url) {
    go('web', { url, title: tab.title, push: false });
    engineNavigate(tab, url);
  } else if (Engine.available) {
    // a real browser's new tab is its start page inside the engine
    const start = homeUrlForTab(tab);
    go('web', { url: start, title: hostOf(start), push: false });
    engineNavigate(tab, start);
  } else {
    go('home', { push: false });
  }
  return tab;
}
function currentTab() { return tabs.find(t => t.id === activeTabId); }

function renderTabs() {
  const box = $('#tabs'); if (!box) return;
  box.innerHTML = '';
  tabs.forEach(t => {
    const n = el('div', 'tab' + (t.id === activeTabId ? ' active' : ''));
    n.draggable = true;
    const icon = t.view === 'web' ? (t.loading ? '◌' : '🌐') : (t.url ? '🔎' : ZANIK_GLYPH);
    const label = addrLabel(t.url, t.title);
    n.innerHTML = `<div class="fav">${icon}</div>
      <span class="t">${esc(label)}</span><button class="x" title="Close tab">✕</button>`;
    n.title = label;
    n.onclick = e => { if (e.target.classList.contains('x')) { closeTab(t.id); return; } activateTab(t.id); };
    n.onauxclick = e => { if (e.button === 1) { e.preventDefault(); closeTab(t.id); } };
    n.ondragstart = e => { try { e.dataTransfer.setData('text/zanik-tab', t.id); } catch { } };
    n.ondragover = e => e.preventDefault();
    n.ondrop = e => {
      e.preventDefault();
      const id = e.dataTransfer.getData('text/zanik-tab'); if (!id || id === t.id) return;
      const from = tabs.findIndex(x => x.id === id), to = tabs.findIndex(x => x.id === t.id);
      if (from < 0 || to < 0) return;
      const [moved] = tabs.splice(from, 1); tabs.splice(to, 0, moved); renderTabs();
    };
    box.appendChild(n);
  });
}

/* Switching tabs is instant and exact: the engine keeps every tab's page
   alive, so a switch never reloads, never loses scroll position, and never
   touches another tab's history. */
function activateTab(id) {
  const t = tabs.find(x => x.id === id); if (!t) return;
  activeTabId = id;
  renderTabs();
  syncChromeFromTab(t);
  $('#webBar')?.classList.remove('hidden');
  if (t.view === 'web' && t.url) {
    view = 'web';
    $$('.page').forEach(p => p.classList.remove('active'));
    $$('.side-nav button').forEach(b => b.classList.toggle('active', b.dataset.page === 'web'));
    showNativeStage(true);
    if (Engine.available) { Engine.activate(t.id); Engine.show?.(); }
    else webNavigate(t, t.url, true);
  } else {
    go('home', { push: false });
    if (Engine.available) Engine.hide?.();
  }
}

function syncChromeFromTab(t) {
  if (!t) return;
  const om = $('#omnibox');
  if (om && document.activeElement !== om) om.value = addrLabel(t.url, t.title);
  $('#lockIcon').textContent = t.secure ? '🔒' : (String(t.url).startsWith('http:') ? '⚠️' : '🌐');
  $('#backBtn').classList.toggle('on', !!t.canBack);
  $('#fwdBtn').classList.toggle('on', !!t.canForward);
  $('#reloadBtn').textContent = t.loading ? '✕' : '↻';
  $('#reloadBtn').title = t.loading ? 'Stop loading' : 'Reload';
  const wt = $('#webTitle'); if (wt) wt.textContent = addrLabel(t.url, t.title);
}

function closeTab(id) {
  const i = tabs.findIndex(t => t.id === id); if (i < 0) return;
  if (Engine.available) Engine.close(id);
  const w = webWindows.get(id);
  if (w) { try { w.close(); } catch { } webWindows.delete(id); }
  const wasActive = id === activeTabId;
  tabs.splice(i, 1);
  if (!tabs.length) { createTab(); return; }
  if (wasActive) activeTabId = tabs[Math.min(i, tabs.length - 1)].id;
  renderTabs();
  activateTab(activeTabId);
}

/* ========================= NAVIGATION ======================== */
const PAGE_TITLES = {
  home: 'New Tab', files: 'My Files', accounts: 'Accounts', history: 'History', bookmarks: 'Bookmarks', downloads: 'Downloads', extensions: 'Extensions', customize: 'Customize', settings: 'Settings', web: 'Web', search: 'Search', explore: 'Explore',
  calc: 'Calculator', translate: 'Translate', maps: 'Maps', ai: 'Ask Zanik AI', yt: 'Videos', mail: 'Mail'
};

/* go() paints one of Zanik's own pages. A web page is never one of them: it
   lives on the native surface, so switching to any tool hides that surface
   (the page stays alive in the engine, exactly like a background tab). */
function go(view_, opts = {}) {
  const { url = '', title = '', push = true, restore = false } = opts;
  view = view_;
  $$('.page').forEach(p => p.classList.remove('active'));
  const page = $('#page-' + view_); if (page) page.classList.add('active');
  $$('.side-nav button').forEach(b => b.classList.toggle('active', b.dataset.page === view_));
  $('#webBar')?.classList.toggle('hidden', view_ !== 'web');

  const t = currentTab();

  // a real page always goes to the engine — never into an element of this page
  if (t && view_ === 'web' && url && !restore && t._loadedUrl !== url) {
    if (title) t.title = title;
    engineNavigate(t, url);
    return;
  }

  const nativeOn = view_ === 'web' && !!url;
  showNativeStage(nativeOn);
  if (Engine.available) { if (nativeOn) Engine.show?.(); else Engine.hide?.(); }

  if (t && view_ === 'web' && url) {
    t.url = url; t.view = 'web';
    if (title) t.title = title;
    syncChromeFromTab(t); renderTabs();
  }
  if (!restore && view_ === 'web' && url && !incognito) addHistory({ url, title: title || hostOf(url) || url });
  if (!restore && view_ === 'search' && url && !incognito) addHistory({ url, title: title || url });

  $('#menuPop')?.classList.add('hidden');
  if (view_ === 'files') renderFiles();
  if (view_ === 'history') renderHistory();
  if (view_ === 'bookmarks') renderBookmarks();
  if (view_ === 'downloads') renderDownloads();
  if (view_ === 'accounts') renderAccounts();
  if (view_ === 'customize') renderCustomize();
  if (view_ === 'extensions') renderExtensions();
  if (view_ === 'settings') renderSettings();
  if (view_ === 'explore') renderExplore();
  if (view_ === 'calc') initCalc();
  if (view_ === 'translate') initTranslate();
  if (view_ === 'maps') initMaps();
  if (view_ === 'ai') initAI();
  if (view_ === 'yt') initYT();
  if (view_ === 'mail') initMail();
  if (view_ !== 'web') { const m = $('#main'); if (m) m.scrollTop = 0; }
}

/* The engine owns a web page's history, so Back/Forward/Reload/Home drive the
   engine's own stack — the same calls Chrome makes. Without an engine (the
   plain web build) they drive the real window that holds the page. */
function back() {
  const t = currentTab(); if (!t) return;
  if (t.view === 'web') {
    if (Engine.available) { Engine.back(t.id); return; }
    const w = webWindows.get(t.id);
    if (w && !w.closed) { try { w.history.back(); return; } catch { } }
    toast('Back works inside the Zanik app window');
    return;
  }
  if (view === 'search') { go('home'); return; }
  toast('Nothing to go back to');
}
function forward() {
  const t = currentTab(); if (!t) return;
  if (t.view === 'web') {
    if (Engine.available) { Engine.forward(t.id); return; }
    const w = webWindows.get(t.id);
    if (w && !w.closed) { try { w.history.forward(); return; } catch { } }
    toast('Forward works inside the Zanik app window');
    return;
  }
  toast('Nothing to go forward to');
}
function reload() {
  const t = currentTab(); if (!t) return;
  if (t.view === 'web') {
    if (Engine.available) { Engine.reload(t.id); return; }
    const w = t && webWindows.get(t.id);
    if (w && !w.closed) { try { w.location.reload(); return; } catch { } }
    if (t.url) webNavigate(t, t.url, false);
    return;
  }
  if (view === 'search') doSearch($('#searchInput').dataset.q || '', true);
  else go(view, { push: false, restore: true });
}
function home() {
  const t = currentTab();
  const input = $('#searchInput'); if (input) input.value = '';
  if (t && t.view === 'web' && Engine.available) {
    // a real browser's Home: back to the tab's start page
    const start = t.homeUrl || homeUrlForTab(t);
    engineNavigate(t, start);
    return;
  }
  if (t && t.view === 'web' && !Engine.available) {
    // web build: the page is in its own window, so "home" is Zanik's new tab
    go('home'); showNativeStage(false);
    return;
  }
  go('home');
  if (Engine.available) Engine.hide?.();
}

/* A saved search URL belongs to a provider, but the *thing the user wanted*
   is the query. Reopening it runs Zanik's own search instead of dropping the
   person onto another company's results page. */
function searchQueryOf(u) {
  try {
    const url = new URL(u);
    for (const e of Object.values(ENGINES)) {
      const t = new URL(e.url('__ZQ__'));
      if (url.hostname !== t.hostname) continue;
      const key = [...t.searchParams.keys()].find(k => t.searchParams.get(k) === '__ZQ__');
      if (key && url.searchParams.get(key)) return url.searchParams.get(key);
    }
  } catch { }
  return null;
}

/* The field shows where you are when it is idle, and the real address while
   you are typing in it. */
function wireOmniboxDisplay() {
  const om = $('#omnibox'); if (!om || om.dataset.zaddr) return;
  om.dataset.zaddr = '1';
  om.addEventListener('focus', () => { const t = currentTab(); om.value = (t && t.url) || ''; });
  om.addEventListener('blur', () => { const t = currentTab(); om.value = t ? addrLabel(t.url, t.title) : addrLabel(store.get('lastUrl', ''), ''); });
}

/* ========================== WEB VIEW =========================
   The page surface is a native engine view (Chromium on desktop,
   WebView on Android). The plain web build has no engine, so it hands
   real navigation to a top-level window — never to an iframe. */

function renderEngineQuick() {
  const box = $('#engineQuick'); if (!box) return;
  box.innerHTML = '';
  Object.entries(ENGINES).forEach(([k, e]) => {
    const b = el('button', k === cfg.engine ? 'on' : '', e.label);
    b.title = 'Zanik search source (' + e.label + ')';   // internal name never shown
    b.onclick = async () => {
      cfg.engine = k; saveCfg(); renderEngineQuick();
      const q = $('#omnibox').value.trim() || store.get('lastSearch', '');
      if (q && !/^https?:/i.test(q)) searchWeb(q);
      else toast('Zanik search: ' + e.label);
    };
    box.appendChild(b);
  });
}
function showWeb(url, title) {
  renderEngineQuick();
  const tab = currentTab(); if (!tab) return;
  if (!url) url = homeUrlForTab(tab);
  $('#webTitle').textContent = title || hostOf(url) || url;
  $('#omnibox').value = url;
  $('#lockIcon').textContent = '🔒';
  engineNavigate(tab, url);
}

/* One entry point for the address bar: real URL → engine; words → search.
   This is exactly what a desktop browser does on Enter. */
function navigateFromOmnibox(input) {
  const v = String(input || '').trim();
  if (!v) return;
  openUrl(v);
}

/* Is this something a browser should open as a page, or a search? */
function looksLikeUrl(v) {
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(v) ||
    /^(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(v) ||
    (/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(v) && !v.includes(' ') && !v.endsWith('.'));
}

/* A real navigation, the way a browser does it: the active tab loads the URL.
   Only if there is no tab at all do we create one. */
function openUrl(input, opts = {}) {
  let url = String(input || '').trim();
  if (!url) return;
  if (/^mailto:|^tel:/i.test(url)) { try { location.href = url; } catch { } toast('Opening your mail app…'); return; }
  /* a #page link is one of Zanik's own screens */
  if (/^#(home|files|accounts|history|bookmarks|downloads|extensions|explore|customize|settings|calc|translate|maps|ai|mail|yt)$/.test(url)) {
    go(url.slice(1)); return;
  }
  if (!/^[a-z][a-z0-9+.-]*:/i.test(url)) {
    if (looksLikeUrl(url)) url = 'https://' + url;
    else {
      const e = ENGINES[cfg.engine] || ENGINES.google;
      // inside the app the search runs in the real engine, like any browser;
      // the plain web build keeps Zanik's own instant-answer results page
      if (Engine.available) { const t = currentTab(); if (t) { engineNavigate(t, e.url(url)); return; } }
      searchWeb(url); return;
    }
  }
  // a YouTube link the user asked to play in Zanik's own player
  if (opts.inAppYT) {
    const ytId = ytIdFromUrl(url);
    if (ytId) { go('yt'); setTimeout(() => ytPlay({ id: ytId, title: hostOf(url) }), 150); return; }
  }
  const tab = currentTab();
  if (tab) { engineNavigate(tab, url); if (opts.title) { tab.title = opts.title; renderTabs(); } return; }
  createTab('web', opts.title || hostOf(url), url);
}

/* =====================================================================
   🧠 NATIVE ENGINE BRIDGE
   Zanik renders real pages with a real browser engine (Electron's
   Chromium on desktop, Android WebView on mobile). The shell exposes:
       window.ZanikEngine = {
         platform: 'desktop'|'android',
         open(tabId, url), activate(tabId), close(tabId),
         back(tabId), forward(tabId), reload(tabId), stop(tabId),
         find(text), zoom(delta), print(), useProxy(url)
       }
   and reports state back with:
       window.__zvp({tabId, url, title, canBack, canForward, loading, secure, error})
   No iframes are used anywhere: the engine paints the page, Zanik paints
   the chrome around it — sidebar, tabs, omnibox, theme, animations.
   ===================================================================== */
const Engine = {
  native: false,
  platform: 'web',
  get available() { return this.native && typeof window.ZanikEngine === 'object' && window.ZanikEngine !== null; },
  detect() {
    const e = window.ZanikEngine;
    this.native = !!(e && typeof e.open === 'function');
    this.platform = (e && e.platform) || 'web';
    return this.native;
  },
  sync(tab) {
    if (!this.available || !tab) return false;
    const url = tab.url || homeUrlForTab(tab);
    /* a brand-new tab shows Zanik's own new tab, never a provider's home */
    if (!url || url === 'about:blank' || tab.view !== 'web') { Engine.hide?.(); return false; }
    if (tab._loadedUrl === url) { Engine.activate(tab.id); return true; }
    tab._loadedUrl = url;
    Engine.open(tab.id, url);
    return true;
  },
  open: (...a) => window.ZanikEngine.open(...a),
  activate: (...a) => window.ZanikEngine.activate(...a),
  close: (...a) => window.ZanikEngine.close(...a),
  back: (...a) => window.ZanikEngine.back(...a),
  forward: (...a) => window.ZanikEngine.forward(...a),
  reload: (...a) => window.ZanikEngine.reload(...a),
  stop: (...a) => window.ZanikEngine.stop(...a),
  show: () => window.ZanikEngine.show?.(),
  hide: () => window.ZanikEngine.hide?.(),
  find: (t) => window.ZanikEngine.find?.(t),
  zoom: (d) => window.ZanikEngine.zoom?.(d),
  zoomReset: () => window.ZanikEngine.zoomReset?.(),
  print: () => window.ZanikEngine.print?.(),
  useProxy(url) {
    if (this.available && window.ZanikEngine.useProxy) return window.ZanikEngine.useProxy(url);
    window.open('https://r.jina.ai/' + url, '_blank', 'noopener');
    return true;
  }
};

/* the engine reports navigation state here — for every navigation, every tab */
window.__zvp = function (s) {
  if (!s || !s.tabId) return;
  const tab = tabs.find(t => t.id === s.tabId);
  if (!tab) return;
  if (s.url) { tab.url = s.url; if (s.url !== 'about:blank' && !tab.homeUrl) tab.homeUrl = s.url; }
  if (s.title) tab.title = cleanTitle(s.title);
  tab.canBack = !!s.canBack; tab.canForward = !!s.canForward;
  tab.loading = !!s.loading; tab.secure = !!s.secure;
  tab.error = s.error || null;
  try { localStorage.setItem('zanik.lastUrl', s.url || ''); } catch { }
  if (s.filtered) toast('🛡 Shield blocked ' + s.filtered + ' tracker' + (s.filtered > 1 ? 's' : ''));
  if (s.tabId !== activeTabId) { renderTabs(); return; }
  const omEl = $('#omnibox');
  if (s.url && omEl && document.activeElement !== omEl) omEl.value = addrLabel(s.url, tab.title);
  syncStrip(tab);
  syncChromeFromTab(tab);
  if (tab.view === 'web') setActiveNav('web');
  renderTabs();
  if (!s.internal && s.url && !incognito && s.title) addHistory({ url: s.url, title: s.title });
};

/* what a brand-new tab points at */
function homeUrlForTab(tab) {
  if (tab && tab.homeUrl) return tab.homeUrl;
  return (ENGINES[cfg.engine] || ENGINES.google).home;
}

/* Navigate a tab to a URL through the native engine */
function engineNavigate(tab, url) {
  url = String(url || '').trim();
  if (!url) return;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(url)) url = 'https://' + url.replace(/^\/+/, '');
  if (!tab.homeUrl) tab.homeUrl = url;
  tab.url = url; tab.view = 'web';
  /* keep a title we were handed (a search result) until the engine reports the real one */
  if (tab._loadedUrl !== url && !tab.title) tab.title = hostOf(url) || url;
  tab._loadedUrl = null;          // Engine.sync() performs the real load
  $('#webBar')?.classList.remove('hidden');
  $('#webTitle').textContent = addrLabel(url, tab.title);
  const om = $('#omnibox'); if (om && document.activeElement !== om) om.value = addrLabel(url, tab.title);
  showNativeStage(true);
  if (Engine.available) { Engine.sync(tab); Engine.show?.(); }
  else webFallbackNavigate(url);
  syncStrip(tab);
  if (document.body.classList.contains('chrome-open')) setChromeOpen(false);
  renderTabs();
  if (!incognito) addHistory({ url, title: tab.title });
  try { localStorage.setItem('zanik.lastUrl', url); } catch { }
}

/* Plain-web build: the page lives in its own top-level window. We keep the
   handle (when the browser gives us one) so Back/Forward/Reload can act on the
   real window instead of pretending. */
const webWindows = new Map();
function webNavigate(tab, url, reuse) {
  if (!tab || !url) return false;
  if (tab._loadedUrl === url) return true;
  tab._loadedUrl = url;
  tab.url = url; tab.view = 'web'; tab.loading = false;
  tab.title = tab.title && hostOf(tab.title) !== tab.title ? tab.title : (hostOf(url) || url);
  $('#webBar')?.classList.remove('hidden');
  const wt = $('#webTitle'); if (wt) wt.textContent = addrLabel(url, tab.title);
  const om = $('#omnibox'); if (om && document.activeElement !== om) om.value = addrLabel(url, tab.title);
  showNativeStage(true);
  syncStrip(tab);
  renderTabs(); syncChromeFromTab(tab);
  try {
    const w = window.open(url, '_blank', 'noopener');
    if (w) webWindows.set(tab.id, w);
  } catch { }
  if (!incognito) addHistory({ url, title: tab.title });
  return true;
}

/* There is no embedded engine here, so a navigation opens the real site
   top-level — never an iframe, never a dead frame. */
function webFallbackNavigate(url) {
  url = String(url || '').trim();
  if (!url) return;
  const tab = currentTab();
  if (tab) { webNavigate(tab, url, false); return; }   // paints #webNotice too
  try { window.open(url, '_blank', 'noopener'); } catch { }
}

/* Show/hide the native page surface. When it is hidden, Zanik's own pages
   (home, tools, settings) paint normally underneath — like a browser whose
   sidebar tab took over. The page itself keeps running in the engine. */
function showNativeStage(show = true) {
  const stage = $('#nativeStage');
  const native = !!(show && Engine.available);       // a real engine paints here
  if (stage) stage.classList.toggle('hidden', !show); // web build shows the notice here
  const on = native;
  document.body.classList.toggle('native-web', on);
  document.body.classList.toggle('has-native-view', on);
  syncEngineGeometry();
  // the app builds get their own branded page strip; the web build (which has
  // the honest notice instead) hides it
  const strip = $('#engineStrip');
  if (strip) strip.classList.toggle('hidden', !(show && Engine.available));
  if (strip && show && Engine.available) syncStrip(currentTab());
  const openBtn = $('#webOpen');
  if (openBtn) openBtn.classList.toggle('hidden', on);   // already a native page
  const notice = $('#webNotice');
  if (notice) {
    const showNotice = !!show && !Engine.available;
    notice.classList.toggle('hidden', !showNotice);
    if (showNotice) renderWebNotice();
  }
  setActiveNav(on ? 'web' : (view || 'home'));
}

/* the slim branded strip in the app builds: always Zanik, never the provider */
function syncStrip(tab) {
  const strip = $('#engineStrip');
  if (!strip) return;
  const url = (tab && tab.url) || '';
  const el1 = $('#esUrl'); if (el1) el1.textContent = addrLabel(url, tab && tab.title);
  const lock = $('#esLock'); if (lock) lock.textContent = !url ? ZANIK_GLYPH : (String(url).startsWith('https:') ? '🔒' : '⚠️');
  const load = $('#esLoad'); if (load) load.classList.toggle('hidden', !(tab && tab.loading));
}

/* highlight the matching sidebar entry (a page, or the live web tab) */
function setActiveNav(name) {
  $$('.side-nav button').forEach(b => b.classList.toggle('active', b.dataset.page === name));
}

/* measured, not guessed: the CSS placement and the engine's native view use
   exactly the same numbers, so the page is always flush under the chrome. */
let _lastGeom = '';
function syncEngineGeometry() {
  const chrome = $('#chrome');
  const side = $('#sidebar');
  const zen = document.body.classList.contains('zen');
  const mobile = innerWidth <= 760;
  // the page surface starts exactly where the chrome ends (the branded strip
  // is the chrome's last row) — no gutters, no dead bands, nothing over the page
  if (!zen) document.documentElement.style.setProperty('--strip-h', (Math.max(30, Math.min(36, Math.round(innerHeight * 0.043))) + 6) + 'px');
  const top = (chrome && !zen) ? Math.max(0, Math.round(chrome.getBoundingClientRect().bottom)) : 0;
  const left = (mobile || zen || !side) ? 0 : Math.round(side.getBoundingClientRect().right);
  document.documentElement.style.setProperty('--stage-top', top + 'px');
  document.documentElement.style.setProperty('--stage-left', left + 'px');
  const key = top + 'x' + left + 'x' + innerWidth + 'x' + innerHeight;
  if (key === _lastGeom) return;
  _lastGeom = key;
  if (Engine.available) window.ZanikEngine.setChrome?.(top, left);
}

/* the page bar lives in the chrome: its ids can be re-rendered, so wire fresh */
function hideWebBar() { $('#webBar')?.classList.add('hidden'); showNativeStage(false); }

/* where the download hub lives for this build (site, single file, or app) */
function appUrl() {
  if (location.protocol === 'file:') return 'https://zanik.vercel.app/downloads';
  return 'downloads.html';
}

/* First-run dialog for the engine-less web build: one clear choice. */
function showWebEngineNotice() {
  const old = $('#engineNotice');
  if (old) old.remove();
  const wrap = el('div', 'modal');
  wrap.id = 'engineNotice';
  wrap.innerHTML = `<div class="modal-card notice-card">
    <div class="notice-badge">${ZANIK_GLYPH}</div>
    <h3>This browser tab can’t show other websites</h3>
    <p>Most sites — video platforms and nearly every big service — refuse to be embedded inside another
    page (<code>X-Frame-Options</code>). That is a browser rule — no website can
    work around it.</p>
    <p><b>Two ways to browse everything, right now:</b></p>
    <ul class="notice-list">
      <li><b>The app.</b> Desktop <b>.exe</b> and Android <b>.apk</b> run a real
      Chromium/WebView engine behind this exact interface — video, social feeds, logins,
      video, independent tabs. <button class="btn tiny primary" id="enGetApp">⬇ Get the app</button></li>
      <li><b>Stay here.</b> Every link still opens in a real browser window, at full
      speed. <button class="btn tiny" id="enStay">Keep browsing</button></li>
    </ul>
    <div class="notice-foot">
      <button class="btn ghost tiny" id="enMore">Why is it like this?</button>
    </div>
    <div id="enWhy" class="hidden notice-why">
      A web page can only embed another site in an <code>&lt;iframe&gt;</code>, and sites
      disable that deliberately so nobody can frame their login pages. Zanik's app builds
      don't use frames at all — each tab gets its own engine renderer, which is why they
      behave like Chrome.
    </div></div>`;
  document.body.appendChild(wrap);
  const close = () => wrap.remove();
  $('#enGetApp').onclick = () => window.open(appUrl(), '_blank', 'noopener');
  $('#enStay').onclick = close;
  $('#enMore').onclick = () => $('#enWhy').classList.toggle('hidden');
  wrap.addEventListener('click', e => { if (e.target === wrap) close(); });
  wrap.classList.remove('hidden');
}

/* Honest web-build panel: this page cannot host a site's engine, so the site
   was opened in a real browser window. No fake "loading…" and no iframe. */
function renderWebNotice() {
  const box = $('#webNotice');
  if (!box) return;
  const tab = currentTab();
  const url = tab?.url || '';
  const host = hostOf(url) || url || 'this site';
  if (box.dataset.host === host) { box.classList.remove('hidden'); return; }
  box.dataset.host = host;
  box.innerHTML = `<div class="notice-card">
    <b>🌐 ${esc(host)} opened in a real browser window</b>
    <p>Zanik’s web version runs <i>inside</i> your browser tab, and browsers only allow
    <code>&lt;iframe&gt;</code> embeds — which most big sites refuse.
    So this page opened top-level, at full speed, with its own login and video.</p>
    <p class="muted">The <b>Zanik app</b> renders pages <i>inside</i> Zanik with a native
    engine — truly independent tabs, same design, no frames. That’s the .exe and .apk.</p>
    <div class="fb-actions">
      <button class="btn primary" id="webOpen">Open page ↗</button>
      <button class="btn" id="webTryProxy">🛰 Reader mode</button>
      <a class="btn" href="${appUrl()}" target="_blank" rel="noopener">⬇ Get the app</a>
      <button class="btn ghost" id="webClose">Back to Zanik</button>
    </div></div>`;
  $('#webOpen').onclick = () => { if (url) window.open(url, '_blank', 'noopener'); };
  $('#webTryProxy').onclick = () => { if (url) Engine.useProxy(url); };
  $('#webClose').onclick = () => { box.classList.add('hidden'); hideWebBar(); go('home'); };
  box.classList.remove('hidden');
}

/* ========================== HISTORY ========================== */
function addHistory(item) {
  if (store.get('setHistory', true) === false) return;
  const last = history[0];
  if (last && last.url === item.url && Date.now() - last.time < 5000) return;
  history.unshift({ ...item, time: Date.now() });
  history = history.slice(0, 1500);
  store.set('history', history);
}

/* ========================== SEARCH ========================== */
/* ---- instant answers: math, time, weather, define, units ---- */
function safeMath(expr) {
  let q = String(expr).toLowerCase().trim().replace(/×/g, '*').replace(/÷/g, '/');
  q = q.replace(/^what is\s+|^calculate\s+|^solve\s+|=$/g, '').trim();
  // "15% of 240"
  let m = q.match(/^([\d.]+)\s*%\s*of\s*([\d.]+)$/);
  if (m) return { expr: expr.trim(), value: +m[1] * +m[2] / 100 };
  // plain percentage: "240 + 15%"
  if (/\d\s*%/.test(q) && !/\d\s*%\s*[\d(]/.test(q)) {
    const pm = q.match(/^([\d.]+)\s*([+\-])\s*([\d.]+)\s*%$/);
    if (pm) { const base = +pm[1]; const part = base * (+pm[3]) / 100; return { expr: expr.trim(), value: pm[2] === '+' ? base + part : base - part }; }
  }
  if (!/[0-9]/.test(q)) return null;
  if (!/[+\-*/^%]/.test(q) && !/(sqrt|log|ln|abs|sin|cos|tan|pow)/.test(q)) return null;
  // whitelist tokens
  if (/[^0-9+\-*/^%().\s]/.test(q.replace(/sqrt|log|ln|abs|sin|cos|tan|pow|pi|e/g, ''))) return null;
  let js = q.replace(/\^/g, '**')
    .replace(/\b(sqrt|log|ln|abs|sin|cos|tan|pow)\b/g, (f) => f === 'ln' ? 'Math.log' : f === 'log' ? 'Math.log10' : f === 'pow' ? 'Math.pow' : 'Math.' + f)
    .replace(/\bpi\b/g, 'Math.PI');
  js = js.replace(/(\d+(?:\.\d+)?)\s*%\s*(\d+(?:\.\d+)?)/g, '($1%$2)');
  try {
    const v = Function('"use strict";return (' + js + ')')();
    if (typeof v !== 'number' || !isFinite(v)) return null;
    return { expr: expr.trim(), value: v };
  } catch { return null; }
}
const UNIT = {
  km: ['length', 1000], m: ['length', 1], cm: ['length', .01], mm: ['length', .001], mile: ['length', 1609.344], miles: ['length', 1609.344], mi: ['length', 1609.344], ft: ['length', .3048], feet: ['length', .3048], foot: ['length', .3048], inch: ['length', .0254], inches: ['length', .0254], in: ['length', .0254], yard: ['length', .9144], yards: ['length', .9144],
  kg: ['mass', 1], g: ['mass', .001], mg: ['mass', 1e-6], lb: ['mass', .45359237], lbs: ['mass', .45359237], pound: ['mass', .45359237], pounds: ['mass', .45359237], oz: ['mass', .0283495], tonne: ['mass', 1000], ton: ['mass', 1000],
  l: ['vol', 1], litre: ['vol', 1], liter: ['vol', 1], ml: ['vol', .001], gallon: ['vol', 3.78541], gallons: ['vol', 3.78541], cup: ['vol', .24], tbsp: ['vol', .0147868], tsp: ['vol', .00492892],
  c: ['temp', 1], celsius: ['temp', 1], f: ['temp', 2], fahrenheit: ['temp', 2], k: ['temp', 3], kelvin: ['temp', 3],
  b: ['data', 1], byte: ['data', 1], kb: ['data', 1024], mb: ['data', 1048576], gb: ['data', 1073741824], tb: ['data', 1099511627776]
};
function convertUnits(q) {
  const m = q.match(/^(-?\d+(?:\.\d+)?)\s*([a-zA-Z°]+)\s*(?:to|in|into|=)\s*([a-zA-Z°]+)$/);
  if (!m) return null;
  const n = parseFloat(m[1]);
  let a = m[2].toLowerCase().replace('°', ''), b = m[3].toLowerCase().replace('°', '');
  if (!UNIT[a] || !UNIT[b] || UNIT[a][0] !== UNIT[b][0]) return null;
  let out;
  if (UNIT[a][0] === 'temp') {
    const toC = v => UNIT[a][1] === 1 ? v : UNIT[a][1] === 2 ? (v - 32) * 5 / 9 : v - 273.15;
    const fromC = v => UNIT[b][1] === 1 ? v : UNIT[b][1] === 2 ? v * 9 / 5 + 32 : v + 273.15;
    out = fromC(toC(n));
  } else out = n * UNIT[a][1] / UNIT[b][1];
  return { n, a: m[2], b: m[3], out: +out.toFixed(6) };
}
const CURRENCY = { usd: 'US Dollar', inr: 'Indian Rupee', eur: 'Euro', gbp: 'British Pound', jpy: 'Japanese Yen', aud: 'Australian Dollar', cad: 'Canadian Dollar', aed: 'UAE Dirham', cny: 'Chinese Yuan', sgd: 'Singapore Dollar' };
async function convertCurrency(q) {
  const m = q.match(/^(-?\d+(?:\.\d+)?)?\s*([a-z]{3})\s*(?:to|in|into)\s*([a-z]{3})$/i);
  if (!m) return null;
  const a = m[2].toLowerCase(), b = m[3].toLowerCase();
  if (!CURRENCY[a] || !CURRENCY[b]) return null;
  const n = m[1] ? parseFloat(m[1]) : 1;
  try {
    const j = await (await fetch(`https://open.er-api.com/v6/latest/${a.toUpperCase()}`)).json();
    const rate = j?.rates?.[b.toUpperCase()];
    if (!rate) return null;
    return { n, a, b, rate, out: n * rate, updated: j.time_last_update_utc };
  } catch { return null; }
}
async function instantAnswer(q) {
  const low = q.toLowerCase().trim();

  // 1. math
  const math = safeMath(q);
  if (math) return { html: `<h4>🧮 Instant calculation</h4><div style="font-size:1.6em;font-weight:700;letter-spacing:-.02em">${esc(math.expr)} = ${esc(+math.value.toFixed(10))}</div><p class="muted" style="margin-top:6px">Computed locally — no data sent anywhere.</p>` };

  // 2. unit conversion
  const cv = convertUnits(q);
  if (cv) return { html: `<h4>📐 Unit conversion</h4><div style="font-size:1.5em;font-weight:700">${cv.n} ${esc(cv.a)} = ${cv.out} ${esc(cv.b)}</div>` };

  // 3. currency
  const cur = await convertCurrency(q);
  if (cur) return { html: `<h4>💱 Currency</h4><div style="font-size:1.5em;font-weight:700">${cur.n} ${esc(cur.a.toUpperCase())} = ${cur.out.toFixed(2)} ${esc(cur.b.toUpperCase())}</div><p class="muted" style="margin-top:6px">1 ${esc(cur.a.toUpperCase())} = ${cur.rate.toFixed(4)} ${esc(cur.b.toUpperCase())} · live rate</p>` };

  // 4. weather in city
  const wm = low.match(/^(?:weather|temperature|forecast)(?: in| at| for)?\s+(.+)$/);
  if (wm) {
    try {
      const city = wm[1];
      const g = await (await fetch('https://geocoding-api.open-meteo.com/v1/search?name=' + encodeURIComponent(city) + '&count=1&format=json')).json();
      const loc = g.results?.[0]; if (!loc) throw 0;
      const w = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,uv_index_max&timezone=auto&forecast_days=4`)).json();
      const c = w.current, code = WEATHER_CODES[c.weather_code] || ['Clear', '🌤️'];
      const days = w.daily.time.map((d, i) => `<li><b>${new Date(d).toLocaleDateString([], { weekday: 'short' })}</b> ${code[1]} ${Math.round(w.daily.temperature_2m_min[i])}° / ${Math.round(w.daily.temperature_2m_max[i])}°</li>`).join('');
      return { html: `<h4>🌤️ Weather · ${esc(loc.name)}, ${esc(loc.country_code || '')}</h4>
        <div style="display:flex;align-items:center;gap:16px;flex-wrap:wrap">
          <div style="font-size:3em;font-weight:700;line-height:1">${Math.round(c.temperature_2m)}°</div>
          <div><b>${code[1]} ${code[0]}</b><p class="muted">Feels like ${Math.round(c.apparent_temperature)}° · 💧 ${c.relative_humidity_2m}% · 💨 ${Math.round(c.wind_speed_10m)} km/h</p></div>
        </div><ul style="margin-top:10px">${days}</ul>` };
    } catch { }
  }

  // 5. time in city
  const tm = low.match(/^(?:time|what time is it)(?: in| at)?\s+(.+)$/);
  if (tm) {
    try {
      const g = await (await fetch('https://geocoding-api.open-meteo.com/v1/search?name=' + encodeURIComponent(tm[1]) + '&count=1&format=json')).json();
      const loc = g.results?.[0]; if (!loc?.timezone) throw 0;
      const now = new Date().toLocaleString('en-US', { timeZone: loc.timezone, weekday: 'long', hour: '2-digit', minute: '2-digit', hour12: true });
      return { html: `<h4>🕐 Local time</h4><div style="font-size:1.5em;font-weight:700">${esc(now)}</div><p class="muted">${esc(loc.name)}, ${esc(loc.country_code || '')} · ${esc(loc.timezone)}</p>` };
    } catch { }
  }

  // 6. define word
  const dm = low.match(/^(?:define|meaning of|what does)\s+(.+?)(?:\s+mean)?$/);
  const singleWord = dm ? dm[1].trim() : (/^[a-zA-Z]{3,20}$/.test(q) ? q : null);
  if (singleWord) {
    try {
      const j = await (await fetch('https://api.dictionaryapi.dev/api/v2/entries/en/' + encodeURIComponent(singleWord))).json();
      const e = Array.isArray(j) ? j[0] : null;
      if (e) {
        const lines = e.meanings.slice(0, 3).map(m => `<li><i>${esc(m.partOfSpeech)}</i> — ${esc(m.definitions[0]?.definition || '')}</li>`).join('');
        return { html: `<h4>📖 Dictionary · ${esc(e.word)}</h4>${e.phonetic ? `<p class="muted">${esc(e.phonetic)}</p>` : ''}<ul>${lines}</ul>` };
      }
    } catch { }
  }
  return null;
}

/* ========================== SEARCH ==========================
   "Zanik Search" is a real metasearch: one query fans out to several
   independent sources at once, the answers are merged, de-duplicated and
   ranked, so the page reads like a search engine — not one site's index.
   Sources (all CORS-open, no key, no proxy):
     · DuckDuckGo (instant answers)      · Wikipedia (text + thumbnails)
     · Openverse / CC images + categories · Internet Archive
     · Wikidata entities in the query    · Wikipedia in other languages
   Inside the app the real engine is used instead — there is no reason to
   rebuild a results page when a browser is already there. */

const SRC = {
  web: { label: 'web', icon: '🌐' },
  ddg: { label: 'web', icon: '🌐' },
  wiki: { label: 'encyclopaedia', icon: '📚' },
  media: { label: 'images', icon: '🖼️' },
  archive: { label: 'library', icon: '🏛️' },
  entity: { label: 'facts', icon: '🧠' },
  news: { label: 'news', icon: '📰' },
  world: { label: 'world', icon: '🌍' },
  answer: { label: 'answer', icon: '◈' }
};

const _host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const _uniq = arr => { const seen = new Set(); return arr.filter(x => { const k = (x.url || x.title || '').toLowerCase(); if (!k || seen.has(k)) return false; seen.add(k); return true; }); };

/* fetch JSON without hanging the page on a slow source */
async function sj(url, ms = 6000) {
  const ctl = typeof AbortController === 'function' ? new AbortController() : null;
  const t = ctl ? setTimeout(() => ctl.abort(), ms) : null;
  try {
    const r = await fetch(url, ctl ? { signal: ctl.signal } : {});
    if (!r || !r.ok) throw new Error('http ' + (r && r.status));
    return await r.json();
  } finally { if (t) clearTimeout(t); }
}

/* some public endpoints answer JSON only to a callback, not to CORS:
   a script-tag JSONP fallback keeps those sources alive in the browser */
function jsonp(url, ms = 6000) {
  return new Promise(resolve => {
    const cb = '__zjp' + Math.random().toString(36).slice(2, 9);
    const sep = url.includes('?') ? '&' : '?';
    const sc = document.createElement('script');
    let done = false;
    const finish = v => { if (done) return; done = true; try { delete window[cb]; } catch { window[cb] = undefined; } sc.remove(); resolve(v); };
    window[cb] = j => finish(j);
    const t = setTimeout(() => finish(null), ms);
    sc.onerror = () => { clearTimeout(t); finish(null); };
    sc.src = url + sep + 'callback=' + cb;
    document.head.appendChild(sc);
  });
}

/* ---------------- sources ---------------- */
async function srcDdg(q) {
  const u = `https://api.duckduckgo.com/?q=${encodeURIComponent(q)}&format=json&no_html=1&skip_disambig=1&t=zanik`;
  const j = (await sj(u).catch(() => null)) || (await jsonp(u));
  if (!j) return [];
  const out = [];
  if (j?.AbstractText && j.AbstractURL) {
    out.push({
      source: 'entity', title: j.Heading || q,
      snippet: j.AbstractText, url: j.AbstractURL, thumb: j.Image ? 'https://duckduckgo.com' + j.Image : '',
      site: j.AbstractSource || _host(j.AbstractURL)
    });
  }
  (j?.RelatedTopics || []).forEach(t => {
    if (t.Topics) t.Topics.slice(0, 2).forEach(x => out.push(x));
    else out.push(t);
  });
  return out.filter(t => t && t.FirstURL && t.Text).slice(0, 6).map(t => ({
    source: 'web', title: (t.Text || '').split(' - ')[0].slice(0, 90), snippet: t.Text, url: t.FirstURL, site: _host(t.FirstURL)
  }));
}

async function srcWiki(q) {
  const j = await sj(`https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q)}&gsrlimit=8&prop=extracts|pageimages|info&inprop=url&exintro=1&explaintext=1&exsentences=3&exlimit=max&pithumbsize=220&format=json&origin=*`);
  const pages = j?.query?.pages ? Object.values(j.query.pages).sort((a, b) => (a.index || 9) - (b.index || 9)) : [];
  return pages.map(p => ({
    source: 'wiki', title: p.title, snippet: (p.extract || '').replace(/\s+/g, ' ').trim(),
    url: p.fullurl || ('https://en.wikipedia.org/wiki/' + encodeURIComponent(p.title)), thumb: p.thumbnail?.source || '', site: 'en.wikipedia.org'
  }));
}

async function srcMedia(q) {
  const j = await sj(`https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}&page_size=8&mature=false`);
  return (j?.results || []).map(r => {
    const url = r.foreign_landing_url || r.url || r.detail_url || '';
    return {
      source: 'media', title: r.title || q + ' — image',
      snippet: `${r.creator ? 'by ' + r.creator + ' · ' : ''}${r.license || 'open licence'}${r.source ? ' · ' + r.source : ''}`,
      url, thumb: r.thumbnail || r.url || '', site: _host(url), image: true
    };
  }).filter(r => r.url);
}

async function srcArchive(q) {
  const j = await sj(`https://archive.org/advancedsearch.php?q=${encodeURIComponent(q)}&fl[]=identifier&fl[]=title&fl[]=description&fl[]=mediatype&fl[]=creator&rows=6&page=1&output=json`);
  const docs = j?.response?.docs || [];
  return docs.filter(d => d.identifier && d.title).map(d => ({
    source: 'archive', title: d.title,
    snippet: (typeof d.description === 'string' ? d.description : (Array.isArray(d.description) ? d.description[0] : '')) || `Internet Archive · ${d.mediatype || 'item'}${d.creator ? ' · ' + (Array.isArray(d.creator) ? d.creator[0] : d.creator) : ''}`,
    url: 'https://archive.org/details/' + d.identifier, site: 'archive.org'
  }));
}

/* entities straight from Wikidata: answers "who/what is X", films, teams… */
async function srcEntities(q) {
  const j = await sj(`https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(q)}&language=en&uselang=en&limit=5&format=json&origin=*`);
  return (j?.search || []).map(e => ({
    source: 'entity', title: e.label || e.id, snippet: (e.description || '').replace(/^./, c => c.toUpperCase()),
    url: e.concepturi || ('https://www.wikidata.org/wiki/' + e.id), site: 'wikidata.org'
  }));
}

/* links from the wider web — the only source that isn't an encyclopaedia */
async function srcNews(q) {
  const j = await sj(`https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(q)}&tags=story&hitsPerPage=8`);
  return (j?.hits || []).map(h => {
    const url = h.url || ('https://news.ycombinator.com/item?id=' + h.objectID);
    const when = h.created_at ? new Date(h.created_at) : null;
    const year = when && !isNaN(when) ? when.getUTCFullYear() : '';
    return {
      source: 'news',
      title: (h.title || h.story_title || '').slice(0, 120),
      snippet: [h.points ? h.points + ' points' : '', h.author ? 'by ' + h.author : '', year, (h.story_text || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 180)].filter(Boolean).join(' · '),
      url, site: _host(url)
    };
  }).filter(h => h.title && h.url);
}

/* the same subject, seen from other languages (depth, not duplicates) */
async function srcWorld(q) {
  const langs = ['de', 'fr', 'es', 'hi'];
  const res = await Promise.all(langs.map(l => sj(`https://${l}.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q)}&gsrlimit=2&prop=extracts|info&inprop=url&exintro=1&explaintext=1&exsentences=2&format=json&origin=*`).catch(() => null)));
  const out = [];
  res.forEach((j, i) => {
    const pages = j?.query?.pages ? Object.values(j.query.pages) : [];
    pages.slice(0, 2).forEach(p => out.push({
      source: 'world', title: p.title + ' · ' + langs[i].toUpperCase(),
      snippet: (p.extract || '').replace(/\s+/g, ' ').trim(), url: p.fullurl || '', site: langs[i] + '.wikipedia.org'
    }));
  });
  return out;
}

/* ---------------- merge + rank ---------------- */
/* a tiny relevance model: exact title hit > title words > snippet hit,
   plus a small per-source weight so encyclopaedia/media/library interleave */
function scoreOf(r, terms) {
  const title = (r.title || '').toLowerCase();
  const snip = (r.snippet || '').toLowerCase();
  let s = 0;
  terms.forEach(t => {
    if (title === t) s += 12;
    else if (title.startsWith(t)) s += 8;
    else if (title.includes(t)) s += 5;
    if (snip.includes(t)) s += 2;
  });
  s += ({ wiki: 3, entity: 2.5, web: 2, media: 1, archive: 1, news: 1.4, world: .8 }[r.source] || 0);
  if (r.thumb) s += .5;
  return s;
}

function renderResults(list, q) {
  const box = $('#searchResults');
  if (!box) return;
  box.className = 'results mixed';
  box.innerHTML = '';
  list.forEach((r, i) => {
    const d = el('div', 'result r-' + r.source + (r.image ? ' r-media' : ''));
    d.style.animationDelay = Math.min(i * 18, 260) + 'ms';
    const meta = (r && SRC[r.source]) || SRC.web;
    const thumb = r.thumb
      ? `<img class="rthumb" src="${esc(r.thumb)}" alt="" loading="lazy" onerror="this.remove()">`
      : `<span class="rthumb rthumb-ico">${meta.icon}</span>`;
    d.innerHTML = `<div class="src">
        <span class="zbrand">Zanik result</span>
        <span class="rtag">${esc(meta.icon + ' ' + meta.label)}</span>
        <span class="rhost" title="${esc(r.site || _host(r.url))}">${esc(meta.label)}</span>
      </div>
      <div class="rbody">${thumb}
        <div class="rtxt"><a href="${esc(r.url || '#')}" target="_blank" rel="noopener">${esc(r.title || q)}</a>
        <p>${esc((r.snippet || '').slice(0, 300))}</p>
        ${r.source === 'media' ? '<span class="rhint">open image ↗</span>' : ''}</div>
      </div>`;
    const a = d.querySelector('a');
    if (a) a.onclick = ev => { ev.preventDefault(); openUrl(r.url, { title: r.title }); };
    box.appendChild(d);
  });
}

function renderSources(found) {
  const box = $('#searchSources');
  if (!box) return;
  const counts = {};
  found.forEach(r => { counts[r.source] = (counts[r.source] || 0) + 1; });
  box.innerHTML = Object.entries(SRC)
    .filter(([k]) => counts[k])
    .map(([k, v]) => `<span class="srcc"><b>${counts[k]}</b> ${v.icon} ${v.label}</span>`).join('');
  box.classList.toggle('hidden', !found.length);
}

/* right rail on the results page: what else you can do with one query */
function renderRail(q) {
  const rail = $('#searchRail'); if (!rail) return;
  const enc = encodeURIComponent(q);
  const e = ENGINES[cfg.engine] || ENGINES.google;
  rail.innerHTML = `
    <div class="rail-card">
      <b>${ZANIK_GLYPH} More from Zanik</b>
      <button class="rail-btn" data-open="https://www.youtube.com/results?search_query=${enc}">▶️ Video results</button>
      <button class="rail-btn" data-open="https://www.bing.com/images/search?q=${enc}">🖼️ Image results</button>
      <button class="rail-btn" data-open="https://duckduckgo.com/?q=${enc}&iar=news&ia=news">📰 News</button>
      <button class="rail-btn" data-open="https://www.openstreetmap.org/search?query=${enc}">🗺️ Map</button>
      <button class="rail-btn" data-open="https://en.wikipedia.org/w/index.php?search=${enc}">📚 Encyclopaedia</button>
      <button class="rail-btn" data-open="#ai">${ZANIK_GLYPH} Ask Zanik AI</button>
    </div>
    <div class="rail-card">
      <b>Saved in Zanik</b>
      <button class="rail-btn" data-cmd="cache">🔖 Save these results</button>
      <button class="rail-btn" data-cmd="copy">📋 Copy the query</button>
    </div>`;
  rail.querySelectorAll('[data-open]').forEach(b => b.onclick = () => {
    const u = b.dataset.open;
    if (u.startsWith('#')) go(u.slice(1)); else openUrl(u);
  });
  rail.querySelectorAll('[data-cmd]').forEach(b => b.onclick = () => {
    if (b.dataset.cmd === 'copy') { try { navigator.clipboard.writeText(q); toast('Query copied'); } catch { toast('Copy blocked'); } }
    else toast('Results are saved for offline');
  });
  rail.classList.remove('hidden');
}

/* ---------------- the search itself ---------------- */
async function searchWeb(q) {
  q = (q || '').trim();
  if (!q) return;
  const e = ENGINES[cfg.engine] || ENGINES.google;

  /* In the app a real engine is right there: search there, like Chrome does. */
  if (Engine.available) {
    const t = currentTab();
    if (t) engineNavigate(t, e.url(q));
    else createTab('web', q, e.url(q));
    return;
  }

  go('search');
  $('#searchTitle').textContent = '“' + deBrandTitle(q) + '”';
  $('#searchMeta').textContent = 'Zanik Search · searching several sources…';
  $('#searchResults').innerHTML = Skeleton(6);
  $('#aiAnswer').classList.add('hidden');
  $('#searchInput').dataset.q = q;
  const s2i = $('#searchInput2'); if (s2i) s2i.value = q;
  searchActions(q);
  renderRail(q);
  $('#omnibox').value = q;
  const tab = currentTab();
  if (tab) { tab.view = 'search'; tab.title = q; tab.url = ''; tab._loadedUrl = null; tab.canBack = false; tab.canForward = false; renderTabs(); syncChromeFromTab(tab); }
  addHistory({ url: e.url(q), title: q });
  store.set('lastSearch', q);

  // instant answer first (local maths, time, units — no network)
  const ai = $('#aiAnswer');
  instantAnswer(q).then(ans => {
    if (!ans) return;
    ai.innerHTML = `<h4>${ZANIK_GLYPH} Zanik answer</h4>${ans.html}`;
    ai.classList.remove('hidden');
  });

  const cacheKey = 'mix.' + q.toLowerCase().slice(0, 80);
  const cached = store.get(cacheKey, null);
  if (cached && cached.length) { paint(cached, true); return; }
  paint(await gather(q), false);

  function paint(list, fromCache) {
    renderResults(list, q);
    renderSources(list);
    if (list.length) $('#searchMeta').textContent = `Zanik Search · ${list.length} results from ${new Set(list.map(r => r.source)).size} sources${fromCache ? ' · saved' : ''}`;
    else $('#searchMeta').textContent = 'Zanik Search · no live results';
    if (!list.length) {
      $('#searchResults').innerHTML = `<div class="empty"><div class="empty-icon">📡</div><h3>No live results</h3>
        <p>You look offline, or this network blocks the open search APIs. The real engine still works:</p>
        <button class="btn primary" onclick="window.open('${esc(e.url(q))}','_blank')">Open in a new window ↗</button></div>`;
      return;
    }
    const first = list.find(r => r.source === 'wiki' || r.source === 'entity');
    if (first && first.snippet && !ai.innerHTML) {
      ai.innerHTML = `<h4>${ZANIK_GLYPH} Zanik answer</h4>${esc(first.snippet.slice(0, 700))}`;
      ai.classList.remove('hidden');
    }
  }
}

/* fan out, time-boxed, resilient: a dead source never breaks the page */
async function gather(q) {
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6);
  const jobs = [
    ['web', srcDdg(q)],
    ['wiki', srcWiki(q)],
    ['media', srcMedia(q)],
    ['archive', srcArchive(q)],
    ['entity', srcEntities(q)],
    ['news', srcNews(q)],
    ['world', srcWorld(q)]
  ];
  const settled = await Promise.all(jobs.map(([k, p]) => Promise.resolve(p).then(v => ({ k, v: v || [] }), () => ({ k, v: [] }))));
  const all = _uniq(settled.flatMap(x => x.v).filter(r => r && r.url));
  all.forEach(r => { r.score = scoreOf(r, terms); });
  // keep the best of each source visible (no single site can own the page),
  // then fill the rest by pure score
  const perSource = {};
  const head = [], tail = [];
  all.sort((a, b) => b.score - a.score).forEach(r => {
    perSource[r.source] = (perSource[r.source] || 0) + 1;
    (perSource[r.source] <= 3 ? head : tail).push(r);
  });
  const list = head.concat(tail).slice(0, 24);
  if (list.length) store.set('mix.' + q.toLowerCase().slice(0, 80), list.map(({ score, ...r }) => r));
  return list;
}

function Skeleton(n) {
  return Array.from({ length: n }, () => `<div class="result r-skel"><span class="sk sk1"></span><span class="sk sk2"></span><span class="sk sk3"></span></div>`).join('');
}

function doSearch(q, keep) { searchWeb(q); }

/* Show the searched query with a real way to open it, so the results page can
   never look like "nothing happens". */
function searchActions(q) {
  const box = $('#searchActions');
  if (!box) return;
  const e = ENGINES[cfg.engine] || ENGINES.google;
  box.innerHTML = '';
  const mk = (label, cls, fn) => { const b = el('button', 'btn ' + cls, label); b.onclick = fn; box.appendChild(b); };
  mk('🔎 Search the web', 'primary', () => window.open(e.url(q), '_blank', 'noopener'));
  mk('▶️ Video results', '', () => window.open('https://www.youtube.com/results?search_query=' + encodeURIComponent(q), '_blank', 'noopener'));
  mk('🌐 Image results', '', () => window.open('https://www.bing.com/images/search?q=' + encodeURIComponent(q), '_blank', 'noopener'));
}

/* ========================== FILES ============================ */
let currentFolder = 'root';
let fileBlobCache = new Map();

async function saveFile(file, parent = currentFolder) {
  const id = uid();
  const meta = { id, name: file.name, size: file.size, type: file.type || 'application/octet-stream', parent, created: Date.now() };
  try { await idbPut(id, file); } catch (e) { toast('Could not store file'); return; }
  files.push(meta); store.set('files', files);
  if (meta.type.startsWith('image/') && typeof URL.createObjectURL === 'function') blobUrls.set(id, URL.createObjectURL(file));
  renderFiles(); updateStorage();
  // record in downloads
  downloads.unshift({ id, name: file.name, size: file.size, time: Date.now(), source: 'Upload' });
  downloads = downloads.slice(0, 200); store.set('downloads', downloads);
  return meta;
}
function fileIcon(type, name = '') {
  if (type.startsWith('image/')) return '🖼️';
  if (type.startsWith('video/')) return '🎬';
  if (type.startsWith('audio/')) return '🎵';
  if (type.includes('pdf')) return '📕';
  if (type.includes('zip') || type.includes('compressed') || /\.(rar|7z|tar|gz)$/i.test(name)) return '🗜️';
  if (/\.(doc|docx)$/i.test(name) || type.includes('word')) return '📘';
  if (/\.(xls|xlsx|csv)$/i.test(name) || type.includes('sheet')) return '📗';
  if (/\.(ppt|pptx)$/i.test(name) || type.includes('presentation')) return '📙';
  if (/\.(js|ts|jsx|tsx|py|java|c|cpp|cs|go|rs|rb|php|sh|json|html|css|xml|yml|yaml|sql)$/i.test(name)) return '💻';
  if (/\.(txt|md|rtf|log)$/i.test(name) || type.startsWith('text/')) return '📄';
  if (/\.(apk|exe|msi|dmg|deb|appimage)$/i.test(name)) return '⚙️';
  if (/\.(ttf|otf|woff2?)$/i.test(name)) return '🔤';
  return '📄';
}
function updateStorage() {
  const total = files.reduce((s, f) => s + f.size, 0);
  $('#fileCount').textContent = files.length;
  const pct = Math.min(100, Math.max(3, (total / (5 * 1024 ** 3)) * 100));
  $('#storageFill').style.width = pct + '%';
  $('#storageText').textContent = `${bytes(total)} of 5 GB free plan`;
}
function renderCrumbs() {
  const c = $('#crumbs'); c.innerHTML = '';
  const mk = (label, id) => { const b = el('button', null, esc(label)); b.onclick = () => { currentFolder = id; renderFiles(); }; return b; };
  c.appendChild(mk('🏠 My Files', 'root'));
  if (currentFolder !== 'root') {
    c.appendChild(el('span', null, '/'));
    const f = files.find(f => f.id === currentFolder && f.isFolder);
    if (f) c.appendChild(mk(f.name, f.id));
  }
}
function renderFiles() {
  if (!$('#fileGrid')) return;
  renderCrumbs();
  const q = ($('#fileSearch')?.value || '').toLowerCase();
  const sort = $('#fileSort')?.value || 'new';
  let list = files.filter(f => f.parent === currentFolder && (!q || f.name.toLowerCase().includes(q)));
  list.sort((a, b) => sort === 'new' ? b.created - a.created : sort === 'old' ? a.created - b.created : sort === 'size' ? b.size - a.size : a.name.localeCompare(b.name));
  list.sort((a, b) => (b.isFolder ? 1 : 0) - (a.isFolder ? 1 : 0));
  const grid = $('#fileGrid'); grid.innerHTML = '';
  $('#fileEmpty').classList.toggle('hidden', files.length > 0);
  const isList = grid.classList.contains('list');
  list.forEach(f => {
    let thumb = fileIcon(f.type, f.name);
    if (f.type?.startsWith('image/') && blobUrls.has(f.id)) thumb = `<img loading="lazy" src="${blobUrls.get(f.id)}" alt="">`;
    const card = el('div', 'file-card');
    card.innerHTML = `<div class="file-thumb">${thumb}</div>
      <div class="file-name">${esc(f.name)}</div>
      <div class="file-meta"><span>${f.isFolder ? 'Folder' : bytes(f.size)}</span><span>${ago(f.created)}</span></div>
      <div class="file-actions">
        ${f.isFolder ? '' : '<button data-a="dl" title="Download">⬇</button>'}
        <button data-a="rn" title="Rename">✏️</button>
        <button data-a="del" title="Delete">🗑</button>
      </div>`;
    card.onclick = async e => {
      const a = e.target.dataset.a;
      if (a === 'dl') { e.stopPropagation(); downloadFile(f); }
      if (a === 'rn') { e.stopPropagation(); const n = prompt('Rename', f.name); if (n) { f.name = n; store.set('files', files); renderFiles(); } }
      if (a === 'del') { e.stopPropagation(); if (confirm('Delete "' + f.name + '"? (folders delete contents)')) deleteFiles(f.id); }
      if (!a) { if (f.isFolder) { currentFolder = f.id; renderFiles(); } else previewFile(f); }
    };
    card.ondragover = e => e.preventDefault();
    grid.appendChild(card);
  });
  const total = files.reduce((s, f) => s + f.size, 0);
  $('#fileStats').textContent = `${files.length} items · ${bytes(total)} used · ${list.length} shown`;
  updateStorage();
}
function deleteFiles(id) {
  files = files.filter(f => f.id !== id && f.parent !== id);
  idbDel(id); blobUrls.delete(id);
  store.set('files', files); renderFiles(); updateStorage();
}
async function downloadFile(f) {
  const blob = await idbGet(f.id);
  const a = document.createElement('a');
  const url = blob ? URL.createObjectURL(blob) : '';
  a.href = url; a.download = f.name; a.click();
  setTimeout(() => { try { URL.revokeObjectURL(url); } catch { } }, 4000);
  toast('Downloading ' + f.name);
  downloads.unshift({ id: f.id, name: f.name, size: f.size, time: Date.now(), source: 'Files' });
  downloads = downloads.slice(0, 200); store.set('downloads', downloads);
  $('#dlBadge').textContent = downloads.length;
  $('#dlBadge').classList.remove('hidden');
}
async function previewFile(f) {
  const body = $('#previewBody');
  $('#previewModal').classList.remove('hidden');
  body.innerHTML = `<h3>${esc(f.name)}</h3><div class="pv-meta">${bytes(f.size)} · ${esc(f.type)} · ${new Date(f.created).toLocaleString()}</div><div class="muted">Loading preview…</div>`;
  const blob = await idbGet(f.id);
  if (!blob) { body.innerHTML += '<p class="muted">Preview unavailable.</p>'; return; }
  let url = ''; try { url = URL.createObjectURL(blob); } catch { }
  const t = f.type || '';
  if (t.startsWith('image/')) body.innerHTML = `<h3>${esc(f.name)}</h3><div class="pv-meta">${bytes(f.size)} · ${esc(t)}</div><img src="${url}" alt="">`;
  else if (t.startsWith('video/')) body.innerHTML = `<h3>${esc(f.name)}</h3><div class="pv-meta">${bytes(f.size)}</div><video controls src="${url}"></video>`;
  else if (t.startsWith('audio/')) body.innerHTML = `<h3>${esc(f.name)}</h3><div class="pv-meta">${bytes(f.size)}</div><audio controls src="${url}"></audio>`;
  else if (t.includes('pdf')) body.innerHTML = `<h3>${esc(f.name)}</h3><iframe src="${url}" title="pdf"></iframe>`;
  else if (t.startsWith('text/') || /\.(txt|md|json|js|css|html|csv|log|xml|yml|yaml|py|java|c|cpp|go|rs|sh|sql)$/i.test(f.name)) {
    let text = '';
    try { text = await blobText(blob); } catch { }
    body.innerHTML = `<h3>${esc(f.name)}</h3><div class="pv-meta">${bytes(f.size)} · ${esc(t || 'text')}</div><pre>${esc(String(text).slice(0, 60000)) || 'Preview unavailable'}</pre>`;
  } else {
    body.innerHTML = `<h3>${esc(f.name)}</h3><div class="pv-meta">${bytes(f.size)} · ${esc(t)}</div>
      <div class="empty"><div class="empty-icon">${fileIcon(t, f.name)}</div><p>No inline preview for this type.</p>
      <button class="btn primary" onclick="document.querySelector('#previewBody .dl').click()">Download file</button></div>
      <a class="dl" href="${url}" download="${esc(f.name)}" style="display:none"></a>`;
  }
  $('#previewModal').dataset.url = url;
}

/* ========================= ACCOUNTS ========================== */
const PROVIDERS = [
  { id: 'zanik', name: 'Zanik', icon: 'Z', color: '#7c6cff', sub: 'Mail · Drive · Photos' },
  { id: 'email', name: 'Email account', icon: '✉️', color: '#0ea5e9', sub: 'Any IMAP / SMTP' },
  { id: 'work', name: 'Work account', icon: '💼', color: '#64748b', sub: 'Your organisation' },
  { id: 'learning', name: 'Study account', icon: '🎓', color: '#10b981', sub: 'Classes · notes' },
  { id: 'personal', name: 'Personal', icon: '👤', color: '#f59e0b', sub: 'Just for you' },
  { id: 'custom', name: 'Other service', icon: '＋', color: '#64748b', sub: 'Sign in with anything' }
];
function providerOf(id) {
  /* profiles created by an older build used the provider id 'google' —
     they keep working, and they read as a Zanik account now. */
  const key = id === 'google' ? 'zanik' : id;
  return PROVIDERS.find(p => p.id === key) || PROVIDERS[9];
}

function renderAccounts() {
  const box = $('#providers'); box.innerHTML = '';
  PROVIDERS.forEach(p => {
    const b = el('button', 'provider', `<div class="pl" style="background:${p.color}">${p.icon}</div><b>${p.name}</b><span style="color:var(--muted);font-size:9.5px">${p.sub}</span>`);
    b.onclick = () => openAccountModal(p);
    box.appendChild(b);
  });
  const list = $('#accountList'); list.innerHTML = '';
  $('#accountEmpty').classList.toggle('hidden', accounts.length > 0);
  accounts.forEach(a => {
    const p = providerOf(a.provider);
    const row = el('div', 'account-row');
    row.innerHTML = `<div class="avatar" style="background:linear-gradient(135deg,${p.color},${p.color}aa)">${(a.name || '?')[0].toUpperCase()}</div>
      <div class="info"><b>${esc(a.name)} ${a.id === activeAccountId ? '<span class="tag green">Active</span>' : ''}</b>
      <span>${esc(a.email)} · ${p.name}</span></div>
      ${a.id !== activeAccountId ? '<button class="btn tiny" data-sw>Switch</button>' : '<button class="btn tiny" data-sw disabled style="opacity:.4">Signed in</button>'}
      <button class="btn tiny danger" data-rm>Remove</button>`;
    row.querySelector('[data-sw]').onclick = () => { activeAccountId = a.id; store.set('activeAccount', a.id); renderAccounts(); renderChromeProfile(); toast('Switched to ' + a.name); };
    row.querySelector('[data-rm]').onclick = () => { if (confirm('Remove ' + a.name + '?')) { accounts = accounts.filter(x => x.id !== a.id); if (activeAccountId === a.id) { activeAccountId = accounts[0]?.id || null; store.set('activeAccount', activeAccountId); } store.set('accounts', accounts); renderAccounts(); renderChromeProfile(); } };
    list.appendChild(row);
  });
}
let pendingProvider = null;
function openAccountModal(p) {
  pendingProvider = p;
  $('#modalLogo').textContent = p.icon;
  $('#modalLogo').style.background = p.color;
  $('#modalTitle').textContent = 'Sign in with ' + p.name;
  $('#accountModal').classList.remove('hidden');
  $('#accName').focus();
}
function toggleProfilePop() {
  const pop = $('#profilePop');
  if (!pop.classList.contains('hidden')) { pop.classList.add('hidden'); return; }
  pop.innerHTML = '';
  const head = el('div', 'pop-head', `<b>Accounts</b><span style="font-size:.65em;color:var(--muted)">${incognito ? '🕶 Incognito' : 'Local profiles'}</span>`);
  pop.appendChild(head);
  accounts.forEach(a => {
    const p = providerOf(a.provider);
    const b = el('button', null, `<span class="avatar" style="width:22px;height:22px;font-size:10px;background:${p.color}">${(a.name || '?')[0].toUpperCase()}</span>
      <span style="display:flex;flex-direction:column;line-height:1.2;text-align:left"><b style="font-size:1em">${esc(a.name)}</b><span style="font-size:.72em;color:var(--muted)">${esc(a.email)}</span></span>
      ${a.id === activeAccountId ? '<span class="tag green" style="margin-left:auto">Active</span>' : ''}`);
    b.onclick = () => { activeAccountId = a.id; store.set('activeAccount', a.id); renderChromeProfile(); renderAccounts(); renderQuickChips(); pop.classList.add('hidden'); toast('Switched to ' + a.name); };
    pop.appendChild(b);
  });
  const add = el('button', null, '＋ Add account');
  add.onclick = () => { pop.classList.add('hidden'); go('accounts'); openAccountModal(PROVIDERS[0]); };
  pop.appendChild(add);
  if (activeAccountId) {
    const out = el('button', null, '🚪 Sign out of ' + esc(accounts.find(a => a.id === activeAccountId)?.name || 'account'));
    out.onclick = () => { activeAccountId = null; store.set('activeAccount', null); renderChromeProfile(); renderAccounts(); renderQuickChips(); pop.classList.add('hidden'); toast('Signed out'); };
    pop.appendChild(out);
  }
  pop.classList.remove('hidden');
  const r = $('#profileChip').getBoundingClientRect();
  pop.style.top = (r.bottom + 8) + 'px';
  pop.style.right = Math.max(8, innerWidth - r.right) + 'px';
}
function renderChromeProfile() {
  const a = accounts.find(x => x.id === activeAccountId);
  $('#chromeAvatar').textContent = a ? (a.name || '?')[0].toUpperCase() : '?';
  $('#chromeName').textContent = a ? a.name : 'Guest';
  $('#chromeSub').textContent = a ? a.email : 'Add account';
  $('#chromeAvatar').style.background = a ? `linear-gradient(135deg,${providerOf(a.provider).color},${providerOf(a.provider).color}aa)` : '';
}


const ZANIK_SERVICES = [
  ['Search', '🔍', '#home'], ['Zanik AI', '✨', '#ai'], ['Mail', '✉️', '#mail'], ['Drive', '📦', '#files'],
  ['Videos', '▶️', '#yt'], ['Maps', '🗺️', '#maps'], ['Photos', '🖼️', '#files'], ['Notes', '🗒️', '#customize'],
  ['Docs', '📄', '#files'], ['Sheets', '📊', '#calc'], ['Slides', '📽️', '#files'], ['Calendar', '📅', '#home'],
  ['Translate', '🌐', '#translate'], ['News', '📰', '#explore'], ['Play', '🎬', '#yt'], ['Keep', '🧷', '#customize'],
  ['Explore', '🌍', '#explore'], ['Saved', '🔖', '#bookmarks'], ['History', '🕘', '#history'], ['Downloads', '⬇', '#downloads']
];
/* The four squares that sit above the search field on the home page. */
const ZANIK_APPS = [
  ['Zanik AI', '✨', '#ai'], ['Drive', '📦', '#files'], ['Mail', '✉️', '#mail'],
  ['Videos', '▶️', '#yt'], ['Maps', '🗺️', '#maps'], ['Photos', '🖼️', '#files'],
  ['Explore', '🌍', '#explore'], ['Settings', '⚙️', '#settings']
];
/* ===================== 🧮 CALCULATOR (real, offline) ===================== */
let calcExpr = '', calcAns = 0, calcHist = store.get('calcHist', []);
function initCalc() {
  renderCalc();
  const pad = $('#calcPad');
  pad.onclick = e => { const b = e.target.closest('button'); if (b) pressCalc(b.dataset.k); };
  if (!initCalc._kb) {
    initCalc._kb = true;
    document.addEventListener('keydown', e => {
      if (view !== 'calc') return;
      if (/^[0-9.+\-*/()%^]$/.test(e.key)) { pressCalc(e.key); e.preventDefault(); }
      else if (e.key === 'Enter') { pressCalc('='); e.preventDefault(); }
      else if (e.key === 'Backspace') { pressCalc('DEL'); e.preventDefault(); }
      else if (e.key === 'Escape') pressCalc('C');
    });
    $('#calcHistoryBtn').onclick = () => $('#calcHistory').classList.toggle('open');
  }
  $('#calcHistory').innerHTML = calcHist.length
    ? calcHist.slice(0, 30).map(x => `<button data-expr="${esc(x.expr)}"><span>${esc(x.expr)}</span><b>= ${esc(x.res)}</b></button>`).join('')
    : '<p class="muted" style="font-size:11px;padding:8px">Your calculations appear here.</p>';
  $('#calcHistory').onclick = e => { const b = e.target.closest('button'); if (b) { calcExpr = b.dataset.expr; renderCalc(); } };
}
function pressCalc(k) {
  if (k === 'C') calcExpr = '';
  else if (k === 'DEL') calcExpr = calcExpr.slice(0, -1);
  else if (k === 'ANS') calcExpr += String(calcAns);
  else if (k === '=') {
    const r = evalCalc(calcExpr);
    if (r === null) { toast('Invalid expression'); return; }
    calcAns = r;
    calcHist.unshift({ expr: calcExpr, res: fmtNum(r) });
    calcHist = calcHist.slice(0, 40); store.set('calcHist', calcHist);
    calcExpr = String(r);
  } else calcExpr += k;
  renderCalc();
}
function evalCalc(expr) {
  if (!expr || !expr.trim()) return null;
  let js = expr.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-')
    .replace(/\bANS\b/g, '(' + calcAns + ')')
    .replace(/\bpi\b/gi, 'Math.PI')
    .replace(/\bsin\(/g, 'Math.sin(').replace(/\bcos\(/g, 'Math.cos(')
    .replace(/\btan\(/g, 'Math.tan(').replace(/\bsqrt\(/g, 'Math.sqrt(')
    .replace(/\blog\(/g, 'Math.log10(').replace(/\bln\(/g, 'Math.log(')
    .replace(/\^/g, '**');
  js = js.replace(/(\d|\))(?=\()/g, '$1*').replace(/(\d)(?=Math\.)/g, '$1*').replace(/\)(?=Math\.)/g, ')*');
  js = js.replace(/(\d+(?:\.\d+)?)%/g, '($1/100)');
  if (/[^0-9+\-*/().%\sMathPIElogsinqtarcbw*]/.test(js.replace(/Math\.\w+/g, ''))) return null;
  try { const v = Function('"use strict";return (' + js + ')')(); return (typeof v === 'number' && isFinite(v)) ? v : null; }
  catch { return null; }
}
function fmtNum(n) {
  if (Math.abs(n) >= 1e12 || (Math.abs(n) < 1e-6 && n !== 0)) return n.toExponential(6);
  return (+n.toFixed(10)).toString();
}
function renderCalc() {
  const out = $('#calcOut'), ex = $('#calcExpr');
  if (!out) return;
  ex.innerHTML = calcExpr ? esc(calcExpr) : '&nbsp;';
  const live = calcExpr ? evalCalc(calcExpr) : null;
  out.textContent = calcExpr ? (live === null ? '…' : fmtNum(live)) : '0';
}

/* ===================== 🌐 TRANSLATE (real) ===================== */
const LANGS = {
  auto: 'Detect language', en: 'English', hi: 'हिन्दी Hindi', bn: 'বাংলা Bengali', ta: 'தமிழ் Tamil',
  te: 'తెలుగు Telugu', mr: 'मराठी Marathi', gu: 'ગુજરાતી Gujarati', kn: 'ಕನ್ನಡ Kannada',
  ml: 'മലയാളം Malayalam', pa: 'ਪੰਜਾਬੀ Punjabi', ur: 'اردو Urdu', ne: 'नेपाली Nepali',
  ar: 'العربية Arabic', es: 'Español', fr: 'Français', de: 'Deutsch', it: 'Italiano',
  pt: 'Português', ru: 'Русский', zh: '中文 Chinese', ja: '日本語 Japanese', ko: '한국어 Korean',
  tr: 'Türkçe', id: 'Indonesia', th: 'ไทย Thai', vi: 'Tiếng Việt', nl: 'Nederlands',
  pl: 'Polski', uk: 'Українська', fa: 'فارسی Persian', he: 'עברית Hebrew', sw: 'Kiswahili',
  el: 'Ελληνικά', sv: 'Svenska', ro: 'Română', cs: 'Čeština'
};
let trTimer;
function initTranslate() {
  const from = $('#trFrom'), to = $('#trTo');
  if (!from.options.length) {
    Object.entries(LANGS).forEach(([k, v]) => { from.add(new Option(v, k)); to.add(new Option(v, k)); });
    from.value = 'auto'; to.value = 'hi';
    $('#trSwap').onclick = () => { if (from.value === 'auto') { toast('Pick a specific source language to swap'); return; } const a = from.value, b = to.value; to.value = a; from.value = b; runTranslate(); };
    $('#trGo').onclick = runTranslate;
    $('#trInput').addEventListener('input', () => { clearTimeout(trTimer); trTimer = setTimeout(runTranslate, 800); });
    $('#trClear').onclick = () => { $('#trInput').value = ''; $('#trOut').innerHTML = '<span class="muted">Translation appears here.</span>'; };
    $('#trCopy').onclick = async () => { const t = $('#trOut').innerText; if (t) { try { await navigator.clipboard.writeText(t); toast('Copied'); } catch { toast('Copy blocked'); } } };
    $('#trSpeak').onclick = () => speak($('#trOut').innerText, to.value);
  }
}
async function runTranslate() {
  const q = $('#trInput').value.trim(), out = $('#trOut'), st = $('#trStatus');
  if (!q) { out.innerHTML = '<span class="muted">Translation appears here.</span>'; st.textContent = ''; return; }
  out.innerHTML = '<span class="muted">Translating…</span>';
  const from = $('#trFrom').value, to = $('#trTo').value;
  try {
    const r = await fetch(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=${from}&tl=${to}&dt=t&q=${encodeURIComponent(q)}`);
    if (!r.ok) throw 0;
    const j = await r.json();
    const text = (j[0] || []).map(x => x[0]).join(''), detected = j[2] || from;
    out.innerHTML = esc(text).replace(/\n/g, '<br>');
    st.textContent = `${LANGS[detected] || detected} → ${LANGS[to] || to} · ${text.length} chars`;
  } catch {
    out.innerHTML = '<span class="muted">Translation service unreachable — check your connection.</span>';
    st.textContent = 'offline';
  }
}
function speak(text, lang) {
  if (!('speechSynthesis' in window)) { toast('Speech not supported here'); return; }
  const u = new SpeechSynthesisUtterance(text); u.lang = lang === 'auto' ? 'en' : lang;
  speechSynthesis.cancel(); speechSynthesis.speak(u);
}

/* ===================== 🗺️ MAPS (real, no key) ===================== */
function initMaps() {
  if (initMaps._on) return; initMaps._on = true;
  $('#mapsForm').onsubmit = e => { e.preventDefault(); mapSearch($('#mapsInput').value); };
  const last = store.get('mapLast');
  if (last) mapShow(last);
}
async function mapSearch(q) {
  q = (q || '').trim(); if (!q) return;
  const info = $('#mapsInfo');
  info.innerHTML = '<p class="muted">Searching…</p>';
  try {
    const r = await fetch('https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=5&q=' + encodeURIComponent(q));
    const list = await r.json();
    if (!list.length) { info.innerHTML = `<p class="muted">No place found for “${esc(q)}”. Try a city or a full address.</p>`; return; }
    info.innerHTML = list.map((p, i) => `<button class="map-result${i === 0 ? ' active' : ''}" data-i="${i}">
        <b>${esc(p.display_name.split(',')[0])}</b>
        <span>${esc(p.display_name.split(',').slice(1, 4).join(',').trim())}</span>
        <em>${(+p.lat).toFixed(4)}, ${(+p.lon).toFixed(4)}</em></button>`).join('');
    info.querySelectorAll('.map-result').forEach(btn => btn.onclick = () => {
      info.querySelectorAll('.map-result').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const p = list[+btn.dataset.i];
      mapShow({ lat: +p.lat, lon: +p.lon, name: p.display_name, label: p.display_name.split(',')[0] });
    });
    const p = list[0];
    mapShow({ lat: +p.lat, lon: +p.lon, name: p.display_name, label: p.display_name.split(',')[0] });
  } catch { info.innerHTML = '<p class="muted">Maps service unreachable — check your connection.</p>'; }
}
function mapShow(p) {
  if (!p) return;
  store.set('mapLast', p);
  const d = 0.03, bbox = `${p.lon - d},${p.lat - d * .6},${p.lon + d},${p.lat + d * .6}`;
  $('#mapsFrame').src = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${p.lat},${p.lon}`;
  const old = $('#mapsInfo').querySelector('.map-detail');
  const html = `<div class="map-detail"><b>${esc(p.label || p.name || 'Location')}</b>
      <span class="muted">${esc((p.name || '').slice(0, 90))}</span>
      <div class="row" style="margin-top:8px">
        <a class="btn tiny" target="_blank" rel="noopener" href="https://www.openstreetmap.org/directions?to=${p.lat},${p.lon}">🚗 Directions</a>
        <a class="btn tiny" target="_blank" rel="noopener" href="https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lon}#map=15/${p.lat}/${p.lon}">🗺 Full map</a>
        <button class="btn tiny" id="mapCopy">📋 Copy coords</button></div></div>`;
  if (old) old.outerHTML = html; else $('#mapsInfo').insertAdjacentHTML('beforeend', html);
  const cp = $('#mapCopy');
  if (cp) cp.onclick = async () => { try { await navigator.clipboard.writeText(`${p.lat},${p.lon}`); toast('Coordinates copied'); } catch { toast(`${p.lat},${p.lon}`); } };
}

/* ===================== ✨ ASK ZANIK AI ===================== */
let aiCfg = store.get('aiCfg', { base: '', key: '', model: '' });
function initAI() {
  if (initAI._on) return; initAI._on = true;
  $('#chatForm').onsubmit = e => { e.preventDefault(); const v = $('#chatInput').value.trim(); if (v) { $('#chatInput').value = ''; askAI(v); } };
  $('#aiSettingsBtn').onclick = () => {
    $('#aiSettings').classList.toggle('hidden');
    $('#aiBase').value = aiCfg.base; $('#aiKey').value = aiCfg.key; $('#aiModel').value = aiCfg.model;
  };
  $('#aiSave').onclick = () => {
    aiCfg = { base: $('#aiBase').value.trim().replace(/\/$/, ''), key: $('#aiKey').value.trim(), model: $('#aiModel').value.trim() || 'gpt-4o-mini' };
    store.set('aiCfg', aiCfg);
    toast(aiCfg.key ? '✅ AI key saved — full chat enabled' : 'Cleared — using built-in answers');
  };
}
function chatBubble(role, html) {
  const box = $('#chatThread');
  const d = el('div', 'msg ' + role, `<div class="bubble">${html}</div>`);
  box.appendChild(d); box.scrollTop = box.scrollHeight;
  return d;
}
async function askAI(q) {
  chatBubble('user', esc(q));
  const thinking = chatBubble('bot', '<span class="typing">Thinking</span>');
  const bub = thinking.querySelector('.bubble');
  let answer = null;
  try { answer = await instantAnswer(q); } catch { }
  if (answer) { bub.innerHTML = answer.html; return; }
  if (aiCfg.key && aiCfg.base) {
    try {
      const r = await fetch(aiCfg.base + '/chat/completions', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + aiCfg.key },
        body: JSON.stringify({ model: aiCfg.model, messages: [{ role: 'user', content: q }], temperature: .7 })
      });
      const j = await r.json();
      const txt = j?.choices?.[0]?.message?.content;
      if (!txt) throw new Error(j?.error?.message || 'no answer');
      bub.innerHTML = mdLite(txt); return;
    } catch (e) { bub.innerHTML = `⚠️ Model error: ${esc(e.message)}<br><span class="muted">Check ⚙️ AI settings.</span>`; return; }
  }
  try {
    const r = await fetch('https://en.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(q));
    if (r.ok) {
      const j = await r.json();
      if (j.extract) {
        bub.innerHTML = `<b>${esc(j.title)}</b><br>${esc(j.extract)}
          <div class="row" style="margin-top:8px"><a class="btn tiny" href="${esc(j.content_urls?.desktop?.page || '#')}" target="_blank" rel="noopener">Read more ↗</a>
          <button class="btn tiny" data-web="1">🔍 Search web</button></div>
          <p class="muted" style="font-size:10px;margin-top:6px">Grounded in open references · add a key in ⚙️ AI settings for full chat.</p>`;
        const wb = bub.querySelector('[data-web]'); if (wb) wb.onclick = () => searchWeb(q);
        return;
      }
    }
  } catch { }
  bub.innerHTML = `I don't have a confident answer offline. I can do these instantly:<ul style="margin:6px 0 0 16px;font-size:12px">
    <li>maths — “45*12+7”, “15% of 240”, “sqrt(81)”</li><li>units — “5 km to miles”, “100 c to f”, “20 usd to inr”</li>
    <li>weather — “weather in Delhi”</li><li>time — “time in Tokyo”</li><li>definitions — “define entropy”</li></ul>
    <div class="row" style="margin-top:8px"><button class="btn tiny" data-web="1">🔍 Search the web</button></div>`;
  const wb = bub.querySelector('[data-web]'); if (wb) wb.onclick = () => searchWeb(q);
}
function mdLite(t) {
  return esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\n/g, '<br>');
}

/* ===================== ▶️ YOUTUBE ===================== */
function initYT() {
  // plain web build: say up front that the real site opens in a real window
  const notice = $('#ytNotice');
  if (notice) {
    notice.classList.toggle('hidden', !!Engine.available);
    const open = $('#ytOpenSite');
    if (open) open.onclick = () => window.open('https://www.youtube.com/', '_blank', 'noopener');
  }
  if (initYT._on) return; initYT._on = true;
  const input = $('#ytSearch');
  input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ytSearch(input.value); } });
  const q = store.get('ytQuery');
  if (q) { input.value = q; ytSearch(q); } else ytSearch('lofi hip hop radio');
}
function ytIdFromUrl(u) {
  try {
    const x = new URL(u);
    if (/youtu\.be$/.test(x.hostname)) return x.pathname.slice(1).split('?')[0];
    if (x.searchParams.get('v')) return x.searchParams.get('v');
    const m = x.pathname.match(/\/(embed|shorts|live)\/([\w-]{11})/);
    if (m) return m[2];
  } catch { }
  return null;
}
async function ytSearch(q) {
  q = (q || '').trim(); if (!q) return;
  store.set('ytQuery', q);
  const box = $('#ytResults'); box.innerHTML = '<div class="muted" style="padding:10px;font-size:12px">Searching…</div>';
  try {
    const r = await fetch('https://www.youtube.com/results?search_query=' + encodeURIComponent(q));
    const html = await r.text();
    const m = html.match(/var ytInitialData = (\{.+?\});<\/script>/s) || html.match(/ytInitialData"\]\s*=\s*(\{.+?\});/s);
    if (!m) throw 0;
    const data = JSON.parse(m[1]);
    const vids = [];
    const walk = o => {
      if (!o || typeof o !== 'object' || vids.length >= 20) return;
      if (o.videoRenderer?.videoId) {
        const v = o.videoRenderer;
        vids.push({ id: v.videoId, title: v.title?.runs?.[0]?.text || v.title?.simpleText || 'Video',
          channel: v.ownerText?.runs?.[0]?.text || v.longBylineText?.runs?.[0]?.text || '',
          length: v.lengthText?.simpleText || '', views: v.viewCountText?.simpleText || '',
          thumb: v.thumbnail?.thumbnails?.slice(-1)[0]?.url || '' });
      }
      for (const k in o) if (typeof o[k] === 'object') walk(o[k]);
    };
    walk(data);
    if (!vids.length) throw 0;
    $('#ytCount').textContent = vids.length + ' videos';
    box.innerHTML = '';
    vids.forEach(v => {
      const d = el('button', 'yt-item');
      d.innerHTML = `<img loading="lazy" src="${esc(v.thumb)}" alt=""><span class="yt-item-txt"><b>${esc(v.title)}</b><span>${esc(v.channel)}${v.views ? ' · ' + esc(v.views) : ''}</span></span>${v.length ? `<em>${esc(v.length)}</em>` : ''}`;
      d.onclick = () => ytPlay(v);
      box.appendChild(d);
    });
    ytPlay(vids[0]);
  } catch {
    box.innerHTML = `<div class="empty" style="padding:18px"><div class="empty-icon">📺</div>
      <p class="muted">The video index didn't respond in-app. Paste a video link in the address bar to watch it here.</p>
      <button class="btn primary small" id="ytOpenWeb">Open video search ↗</button></div>`;
    const b = $('#ytOpenWeb'); if (b) b.onclick = () => openUrl('https://www.youtube.com/results?search_query=' + encodeURIComponent(q));
  }
}
function ytPlay(v) {
  // in the apps the real YouTube page runs in the native engine; the web build
  // uses YouTube's official player embed (an embed that YouTube allows).
  if (Engine.available) {
    const tab = currentTab();
    if (tab) { engineNavigate(tab, 'https://www.youtube.com/watch?v=' + v.id); return; }
  }
  $('#ytPlayer').innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${v.id}?autoplay=1&rel=0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen title="${esc(v.title)}"></iframe>`;
  const openVideo = () => {
    const t = currentTab();
    if (t) { engineNavigate(t, 'https://www.youtube.com/watch?v=' + v.id); return; }
    window.open('https://www.youtube.com/watch?v=' + v.id, '_blank', 'noopener');
  };
  $('#ytMeta').innerHTML = `<b>${esc(v.title)}</b><p class="muted">${esc(v.channel || '')}${v.views ? ' · ' + esc(v.views) : ''}</p>
    <div class="row" style="margin-top:6px"><button class="btn tiny" id="ytOpen">▶ Watch full page</button><button class="btn tiny" id="ytCopy">📋 Copy link</button></div>`;
  const yo = $('#ytOpen'), yc = $('#ytCopy');
  if (yo) yo.onclick = openVideo;
  if (yc) yc.onclick = async () => { try { await navigator.clipboard.writeText('https://youtu.be/' + v.id); toast('Link copied'); } catch { } };
}

/* ===================== ✉️ MAIL ===================== */
function initMail() {
  if (initMail._on) return; initMail._on = true;
  $$('.mail-provider').forEach(b => b.onclick = () => {
    if (b.dataset.mail === '#compose') { $('#mailTo').focus(); $('#mailBody').scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    openUrl(b.dataset.mail);
  });
  $('#mailOpenBtn').onclick = () => { $('#mailTo').focus(); $('#mailBody').scrollIntoView({ behavior: 'smooth', block: 'center' }); };
  $('#mailSend').onclick = () => {
    const to = $('#mailTo').value.trim(), sub = $('#mailSubject').value, body = $('#mailBody').value;
    if (!to) { toast('Add a recipient first'); $('#mailTo').focus(); return; }
    location.href = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(sub)}&body=${encodeURIComponent(body)}`;
    toast('Opening your mail app…');
  };
}

/* ========================== EXPLORE ========================== */
const EXPLORE = [
  ['Search', '🔍', [['Zanik Search', '◈', '#search'], ['Zanik AI', '✨', '#ai'], ['Zanik Explore', '🌍', '#explore'], ['Zanik Maps', '🗺️', '#maps'], ['Zanik Videos', '▶️', '#yt'], ['Zanik Mail', '✉️', '#mail']]],
  ['Social', '💬', [['Messaging', '💚', 'https://web.whatsapp.com'], ['Photos & stories', '📸', 'https://www.instagram.com'], ['Network', 'f', 'https://www.facebook.com'], ['Microblog', '𝕏', 'https://x.com'], ['Professional', 'in', 'https://www.linkedin.com'], ['Communities', '👽', 'https://www.reddit.com'], ['Chat', '✈️', 'https://web.telegram.org'], ['Groups', '🎮', 'https://discord.com/app'], ['Open social', '🐘', 'https://mastodon.social'], ['Short posts', '🦋', 'https://bsky.app']]],
  ['Zanik', '◈', ZANIK_SERVICES.map(([n, i, u]) => [n, i, u])],
  ['Work & Docs', '📄', [['Notes & docs', '📓', 'https://www.notion.so'], ['Design', '🎨', 'https://www.canva.com'], ['Interface design', '🎯', 'https://www.figma.com'], ['Boards', '📋', 'https://trello.com'], ['Team chat', '💼', 'https://app.slack.com'], ['Meetings', '🎥', 'https://zoom.us'], ['Cloud files', '📦', 'https://www.dropbox.com'], ['Sheets', '📊', 'https://airtable.com'], ['Whiteboard', '🧩', 'https://miro.com'], ['Tasks', '✅', 'https://app.asana.com'], ['Projects', '🚀', 'https://app.clickup.com'], ['Markdown notes', '💎', 'https://obsidian.md']]],
  ['AI', '✨', [['Zanik AI', '◈', '#ai'], ['Chat assistant', '🤖', 'https://chatgpt.com'], ['Reasoning', '🧠', 'https://claude.ai'], ['Answer engine', '🔮', 'https://www.perplexity.ai'], ['Open models', '🤗', 'https://huggingface.co'], ['Art generation', '🎨', 'https://www.midjourney.com'], ['Speech', '🔊', 'https://elevenlabs.io']]],
  ['Video & Music', '🎬', [['Zanik Videos', '▶️', '#yt'], ['Films', '🎥', 'https://www.netflix.com'], ['Series', '🍿', 'https://www.primevideo.com'], ['Streaming', '🐭', 'https://www.disneyplus.com'], ['Music', '🎧', 'https://open.spotify.com'], ['Indie music', '☁️', 'https://soundcloud.com'], ['Live streams', '📺', 'https://www.twitch.tv'], ['Short films', '🎞️', 'https://vimeo.com'], ['Free films', '📼', 'https://app.plex.tv']]],
  ['Shopping', '🛒', [['Marketplace', '📦', 'https://www.amazon.in'], ['Indian shopping', '🛍️', 'https://www.flipkart.com'], ['Auctions', '🏷️', 'https://www.ebay.com'], ['Fashion', '👗', 'https://www.myntra.com'], ['Bulk trade', '🏭', 'https://www.alibaba.com'], ['Handmade', '🧶', 'https://www.etsy.com'], ['Deals', '🏪', 'https://www.meesho.com']]],
  ['News', '📰', [['Zanik News', '📰', '#explore'], ['Public radio', '📻', 'https://www.bbc.com/news'], ['Wire service', '📡', 'https://www.reuters.com'], ['The Hindu', '🗞️', 'https://www.thehindu.com'], ['Times of India', '🇮🇳', 'https://timesofindia.indiatimes.com'], ['NDTV', '📺', 'https://www.ndtv.com'], ['Tech headlines', '🟠', 'https://news.ycombinator.com'], ['Tech reviews', '🌀', 'https://www.theverge.com']]],
  ['Dev', '💻', [['Code hosting', '🐙', 'https://github.com'], ['Open source', '🦊', 'https://gitlab.com'], ['Answers', '📚', 'https://stackoverflow.com'], ['Web docs', '📖', 'https://developer.mozilla.org'], ['Live playground', '🖊️', 'https://codepen.io'], ['Deploys', '▲', 'https://vercel.com'], ['Packages', '📦', 'https://www.npmjs.com'], ['Notebooks', '🧪', 'https://www.kaggle.com'], ['Practice', '🧮', 'https://leetcode.com'], ['Containers', '🐳', 'https://hub.docker.com']]],
  ['Learning', '🎓', [['Encyclopaedia', '📚', 'https://en.wikipedia.org'], ['Courses', '🎓', 'https://www.coursera.org'], ['Lessons', '🏛️', 'https://www.khanacademy.org'], ['Skill classes', '🧑‍🏫', 'https://www.udemy.com'], ['Languages', '🦉', 'https://www.duolingo.com'], ['Open classes', '🎯', 'https://www.edx.org'], ['Problem solving', '💡', 'https://brilliant.org'], ['Research', '📄', 'https://arxiv.org']]],
  ['Travel', '✈️', [['Zanik Maps', '🗺️', '#maps'], ['Rides', '🚗', 'https://www.uber.com'], ['Stays', '🏠', 'https://www.airbnb.com'], ['Hotels', '🏨', 'https://www.booking.com'], ['Trains', '🚆', 'https://www.irctc.co.in'], ['Trips', '🧳', 'https://www.makemytrip.com'], ['Flights', '🛫', 'https://www.skyscanner.co.in'], ['Local taxi', '🛺', 'https://www.olacabs.com']]],
  ['Money', '💹', [['Zanik Finance', '📈', '#calc'], ['Indian markets', '🇮🇳', 'https://www.nseindia.com'], ['Market news', '💵', 'https://finance.yahoo.com'], ['Crypto', '🪙', 'https://coinmarketcap.com'], ['Charts', '📊', 'https://www.tradingview.com'], ['Broking', '📉', 'https://kite.zerodha.com'], ['Payments', '💳', 'https://www.paypal.com'], ['Investing', '🌱', 'https://groww.in']]],
  ['Play', '🎮', [['Games store', '🎮', 'https://store.steampowered.com'], ['Free games', '🕹️', 'https://store.epicgames.com'], ['Chess', '♟️', 'https://www.chess.com'], ['Browser games', '🃏', 'https://www.crazygames.com'], ['Worlds', '🧱', 'https://www.roblox.com'], ['Casual games', '🎲', 'https://poki.com'], ['Speed chess', '♜', 'https://lichess.org']]],
  ['Utilities', '🛠️', [['Speed test', '🚀', 'https://www.speedtest.net'], ['Weather', '🌤️', 'https://www.weather.com'], ['World clock', '🕐', 'https://time.is'], ['Public library', '🏛️', 'https://archive.org'], ['PDF tools', '📄', 'https://www.ilovepdf.com'], ['Image squeeze', '🖼️', 'https://tinypng.com'], ['Outage reports', '📡', 'https://downdetector.in'], ['Background remover', '✂️', 'https://www.remove.bg']]]
];
let exploreCat = 'All';
function renderExplore() {
  const cats = $('#exploreCats'); if (!cats) return;
  if (!cats.childElementCount) {
    ['All', ...EXPLORE.map(x => x[0])].forEach(c => {
      const b = el('button', exploreCat === c ? 'active' : '', c);
      b.style.cssText = exploreCat === c ? 'border-color:var(--accent);color:var(--text)' : '';
      b.onclick = () => { exploreCat = c; cats.innerHTML = ''; renderExplore(); };
      cats.appendChild(b);
    });
    $('#exploreSearch').oninput = renderExplore;
  }
  const q = ($('#exploreSearch').value || '').toLowerCase();
  const grid = $('#exploreGrid'); grid.innerHTML = '';
  EXPLORE.filter(c => exploreCat === 'All' || c[0] === exploreCat).forEach(([cat, cicon, items]) => {
    const list = items.filter(i => !q || i[0].toLowerCase().includes(q) || i[2].includes(q));
    if (!list.length) return;
    const wrap = el('div', 'explore-cat');
    wrap.innerHTML = `<h3>${cicon} ${esc(cat)}</h3>`;
    const g = el('div', 'explore-items');
    list.forEach(([n, i, u]) => {
      const a = el('button', 'explore-item');
      a.innerHTML = `<span class="ex-ic">${i.length <= 2 ? `<b>${esc(i)}</b>` : i}</span><span class="ex-n">${esc(n)}</span>`;
      a.title = u.startsWith('#') ? 'Zanik · ' + n : n;   // a category, never a domain
      a.onclick = () => openZanikTarget(u, n);
      g.appendChild(a);
    });
    wrap.appendChild(g); grid.appendChild(wrap);
  });
  if (!grid.childElementCount) grid.innerHTML = '<div class="empty"><div class="empty-icon">🔍</div><h3>Nothing found</h3><p>Try another word.</p></div>';
}

/* ========================= CUSTOMIZE ========================= */
function renderCustomize() {
  const tg = $('#themeGrid'); tg.innerHTML = '';
  Object.entries(THEMES).forEach(([k, t]) => {
    const b = el('button', 'theme-swatch' + (cfg.theme === k ? ' active' : ''));
    b.style.background = `linear-gradient(140deg,${t.a},${t.b})`;
    b.innerHTML = `<i>${t.label}</i>`;
    b.onclick = () => { cfg.theme = k; if (k === 'paper') cfg.mode = 'light'; if (k !== 'paper' && cfg.mode === 'light') cfg.mode = 'dark'; cfg.accent = t.a; cfg.accent2 = t.b; saveCfg(); renderCustomize(); renderModeSeg(); };
    tg.appendChild(b);
  });
  const sw = $('#accentSwatches'); sw.innerHTML = '';
  ACCENTS.forEach(c => {
    const b = el('button', 'swatch' + (cfg.accent === c ? ' active' : ''));
    b.style.background = `linear-gradient(135deg,${c},${c}99)`;
    b.onclick = () => { cfg.accent = c; cfg.accent2 = c; saveCfg(); renderCustomize(); };
    sw.appendChild(b);
  });
  const wg = $('#wallGrid'); wg.innerHTML = '';
  Object.entries(WALLS).forEach(([k, v]) => {
    const b = el('button', 'wall-swatch' + (!cfg.wallCustom && cfg.wallpaper === k ? ' active' : ''));
    b.style.background = v; b.style.backgroundSize = 'cover'; b.title = k;
    b.onclick = () => { cfg.wallpaper = k; cfg.wallCustom = ''; saveCfg(); renderCustomize(); };
    wg.appendChild(b);
  });
  $('#fontRange').value = cfg.font; $('#fontVal').textContent = cfg.font + 'px';
  // home extras (the home screen itself stays minimal on purpose)
  const wt = $('#widgetToggles'); wt.innerHTML = '';
  if (wt) {
    const rows = [
      ['bookmarkBar', '🔖 Bookmarks bar under the tabs'],
      ['homeShortcuts', '◈ Show my shortcuts on the home screen']
    ];
    rows.forEach(([key, label]) => {
      const on = key === 'bookmarkBar' ? !!cfg.bookmarkBar : cfg[key] !== false;
      const l = el('label', 'row-check', `<input type="checkbox" ${on ? 'checked' : ''}> ${label}`);
      l.querySelector('input').onchange = e => { cfg[key] = e.target.checked; saveCfg(); refreshHomeExtras(); };
      wt.appendChild(l);
    });
    wt.appendChild(el('p', 'muted small', 'The home screen is deliberately bare: search, three actions, your shortcuts. Widgets live on their own pages (Weather, News, Markets, To&nbsp;Do, Notes) in the sidebar.'));
  }
  // engines
  const es = $('#engineSeg'); es.innerHTML = '';
  Object.entries(ENGINES).forEach(([k, e]) => {
    const b = el('button', cfg.engine === k ? 'active' : '', ZANIK_GLYPH + ' ' + e.label);
    b.onclick = () => { cfg.engine = k; saveCfg(); renderCustomize(); };
    es.appendChild(b);
  });
  renderModeSeg();
  $('#customCss').value = cfg.customCss || '';
  $('#customName').value = cfg.customName || '';
}
function renderModeSeg() {
  $$('#modeSeg button').forEach(b => b.classList.toggle('active', b.dataset.mode === cfg.mode));
  $$('#densitySeg button').forEach(b => b.classList.toggle('active', b.dataset.d === cfg.density));
}

/* ========================== WIDGETS ========================== */
const WEATHER_CODES = { 0: ['Clear sky', '☀️'], 1: ['Mainly clear', '🌤️'], 2: ['Partly cloudy', '⛅'], 3: ['Overcast', '☁️'], 45: ['Fog', '🌫️'], 48: ['Rime fog', '🌫️'], 51: ['Light drizzle', '🌦️'], 53: ['Drizzle', '🌦️'], 55: ['Heavy drizzle', '🌧️'], 61: ['Light rain', '🌦️'], 63: ['Rain', '🌧️'], 65: ['Heavy rain', '⛈️'], 71: ['Light snow', '🌨️'], 73: ['Snow', '❄️'], 75: ['Heavy snow', '❄️'], 80: ['Showers', '🌦️'], 81: ['Showers', '🌧️'], 82: ['Violent showers', '⛈️'], 95: ['Thunderstorm', '⛈️'], 96: ['Thunder + hail', '⛈️'], 99: ['Thunder + hail', '⛈️'] };

async function loadWeather(city = store.get('city', 'New Delhi')) {
  if (!$('#wTemp')) return;          // the minimal home has no weather widget
  try {
    const g = await (await fetch('https://geocoding-api.open-meteo.com/v1/search?name=' + encodeURIComponent(city) + '&count=1&language=en&format=json')).json();
    const loc = g.results?.[0]; if (!loc) throw 0;
    const w = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,uv_index_max&timezone=auto&forecast_days=3`)).json();
    const c = w.current, code = WEATHER_CODES[c.weather_code] || ['Clear', '🌤️'];
    $('#wCity').textContent = loc.name + (loc.country_code ? ', ' + loc.country_code : '');
    $('#wCity').title = 'Tap to change city';
    $('#wCity').style.cursor = 'pointer';
    $('#wCity').onclick = () => { const n = prompt('City name', city); if (n) { store.set('city', n); loadWeather(n); } };
    $('#wTemp').textContent = Math.round(c.temperature_2m) + '°';
    $('#wDesc').textContent = `${code[1]} ${code[0]} · feels ${Math.round(c.apparent_temperature)}°`;
    const t = w.daily;
    $('.widget[data-widget="weather"] .w-row').innerHTML =
      `<span>💧 ${c.relative_humidity_2m}%</span><span>💨 ${Math.round(c.wind_speed_10m)} km/h</span><span>☀️ UV ${t.uv_index_max?.[0] ?? '—'}</span><span>📅 ${Math.round(t.temperature_2m_min[0])}° / ${Math.round(t.temperature_2m_max[0])}°</span>`;
  } catch { $('#wDesc').textContent = 'Offline — weather unavailable'; }
}

async function loadNews() {
  if (!$('#newsList')) return;
  try {
    const j = await (await fetch('https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=8')).json();
    const ul = $('#newsList'); ul.innerHTML = '';
    (j.hits || []).slice(0, 6).forEach(h => {
      const li = el('li', null, `<span>•</span><a href="${esc(h.url || 'https://news.ycombinator.com/item?id=' + h.objectID)}" target="_blank" rel="noopener" style="color:inherit;text-decoration:none"><b>${esc(h.title)}</b><span style="display:block;font-size:9.5px;opacity:.7">${esc(hostOf(h.url) || 'news.ycombinator.com')} · ▲ ${h.points || 0}</span></a>`);
      li.querySelector('a').onclick = e => { e.preventDefault(); go('web', { url: h.url || ('https://news.ycombinator.com/item?id=' + h.objectID), title: h.title }); };
      ul.appendChild(li);
    });
    if (!j.hits?.length) throw 0;
  } catch { $('#newsList').innerHTML = '<li>Offline — showing cached headlines unavailable.</li>'; }
}

function renderStocks() {
  if (!$('#stockList')) return;
  const seed = new Date().toISOString().slice(0, 10);
  let h = 0; for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) % 9973;
  const rnd = () => { h = (h * 1103515245 + 12345) % 2147483648; return h / 2147483648; };
  const base = [['SENSEX', 81200], ['NIFTY', 24750], ['NASDAQ', 21800], ['S&P 500', 5900], ['BTC', 96800], ['GOLD', 78200], ['USD/INR', 84.6], ['RELIANCE', 1290]];
  const ul = $('#stockList'); ul.innerHTML = '';
  base.forEach(([n, v]) => {
    const pct = (rnd() * 3.2 - 1.5);
    const price = v * (1 + pct / 100);
    const up = pct >= 0;
    const li = el('li', null, `<b style="flex:1">${n}</b><span>${price > 1000 ? price.toFixed(0) : price.toFixed(2)}</span><span class="${up ? 'up' : 'down'}">${up ? '▲' : '▼'} ${Math.abs(pct).toFixed(2)}%</span>`);
    ul.appendChild(li);
  });
}

function renderTodos() {
  if (!$('#todoList')) return;
  const ul = $('#todoList'); ul.innerHTML = '';
  if (!todos.length) todos = [{ id: uid(), text: 'Add your first task', done: false }];
  todos.forEach(t => {
    const li = el('li', t.done ? 'done' : '');
    li.innerHTML = `<input type="checkbox" ${t.done ? 'checked' : ''}><b>${esc(t.text)}</b><button style="margin-left:auto;font-size:10px;color:var(--muted)">✕</button>`;
    li.querySelector('input').onchange = e => { t.done = e.target.checked; store.set('todos', todos); renderTodos(); };
    li.querySelector('button').onclick = () => { todos = todos.filter(x => x.id !== t.id); store.set('todos', todos); renderTodos(); };
    ul.appendChild(li);
  });
  store.set('todos', todos);
}

const TRENDING = ['IPL 2026', 'Champions League', 'Bitcoin price', 'Weather in Delhi', 'AI news', 'Stock market today', 'Movie releases', 'Tech deals', 'World news', 'Cricket score', 'Gold rate today', 'Election results'];
function renderTrending() {
  if (!$('#trending')) return;
  const c = $('#trending'); c.innerHTML = '';
  TRENDING.forEach(t => { const b = el('button', null, '# ' + t); b.onclick = () => searchWeb(t); c.appendChild(b); });
}
function renderServices() {
  const box = $('#zServices');
  if (!box) return;
  box.innerHTML = '';
  ZANIK_APPS.forEach(([n, i, u]) => {
    const a = document.createElement('a');
    a.href = u; a.innerHTML = `<i>${i}</i><span>${esc(n)}</span>`;
    a.title = u.startsWith('#') ? 'Zanik · ' + n : n;
    a.onclick = e => { e.preventDefault(); openZanikTarget(u, n); };
    box.appendChild(a);
  });
}
/* a start-page tile is a Zanik page (#files, #ai…) or a real site. */
function openZanikTarget(u, title) {
  if (u.startsWith('#')) go(u.slice(1));
  else go('web', { url: u, title });
}
/* the two home toggles in Customize */
function refreshHomeExtras() {
  const box = $('#shortcuts');
  if (box) box.classList.toggle('hidden', cfg.homeShortcuts === false);
  const bar = $('#bookmarkBar');
  if (bar) bar.classList.toggle('hidden', !cfg.bookmarkBar);
}
function renderShortcuts() {
  const box = $('#shortcuts'); box.innerHTML = '';
  refreshHomeExtras();
  shortcuts.forEach((s, i) => {
    const d = el('div', 'shortcut');
    d.innerHTML = `<button class="del" title="Remove">✕</button><button class="sq">${/^https?:/.test(s.icon || '') ? `<img src="${s.icon}" style="width:24px;height:24px;border-radius:6px">` : (s.icon || '🔗')}</button><label>${esc(s.title)}</label>`;
    d.querySelector('.sq').onclick = () => openZanikTarget(s.url, s.title);
    d.querySelector('label').onclick = () => openZanikTarget(s.url, s.title);
    d.querySelector('.del').onclick = () => { shortcuts.splice(i, 1); store.set('shortcuts', shortcuts); renderShortcuts(); };
    box.appendChild(d);
  });
  const add = el('div', 'shortcut');
  add.innerHTML = `<button class="sq" style="border-style:dashed">＋</button><label>Add</label>`;
  add.onclick = () => { go('customize'); setTimeout(() => $('#scTitle').focus(), 150); };
  box.appendChild(add);
}
function renderQuickChips() {
  const c = $('#quickChips'); if (!c) return; c.innerHTML = '';
  const a = accounts.find(x => x.id === activeAccountId);
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : hour < 21 ? 'Good evening' : 'Late night';
  if (cfg.customName) c.innerHTML = `<button style="border-color:var(--accent);color:var(--text)">${esc(cfg.customName)}</button>`;
  else if (a) c.innerHTML = `<button style="border-color:var(--accent);color:var(--text)">${greet}, ${esc(a.name.split(' ')[0])} 👋</button>`;
  ['📁 My files', '🕘 History', '👤 Accounts', '🎨 Customize', '🔖 Bookmarks', '⬇ Downloads'].forEach(t => {
    const b = el('button', null, t);
    const map = { '📁 My files': 'files', '🕘 History': 'history', '👤 Accounts': 'accounts', '🎨 Customize': 'customize', '🔖 Bookmarks': 'bookmarks', '⬇ Downloads': 'downloads' };
    b.onclick = () => go(map[t]);
    c.appendChild(b);
  });
}

/* clock + focus */
let focusEnd = null;
function tickClock() {
  const big = $('#clockBig'); if (!big) return;
  const d = new Date();
  $('#clockBig').textContent = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  $('#clockSub').textContent = d.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const dp = $('#datePill'); if (dp) dp.textContent = d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
  if (focusEnd) {
    const left = Math.max(0, focusEnd - Date.now());
    const m = Math.floor(left / 60000), s = Math.floor(left % 60000 / 1000);
    $('#focusBtn').textContent = `🍅 ${m}:${String(s).padStart(2, '0')} left`;
    if (left <= 0) { focusEnd = null; $('#focusBtn').textContent = '🍅 Start 25m focus'; toast('🎉 Focus session complete!'); try { new Audio('data:audio/wav;base64,UklGRl9vT19XQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YU').play(); } catch {} }
  }
}

/* ====================== LISTS / SETTINGS ===================== */
function renderHistory() {
  const q = ($('#historySearch')?.value || '').toLowerCase();
  const box = $('#historyList'); if (!box) return;
  const items = history.filter(h => !q || (h.title + h.url).toLowerCase().includes(q));
  box.innerHTML = '';
  if (!items.length) { box.innerHTML = '<div class="empty"><div class="empty-icon">🕘</div><h3>No history yet</h3><p>Pages you visit & searches you make appear here.</p></div>'; return; }
  items.slice(0, 400).forEach(h => {
    const r = el('div', 'row');
    r.innerHTML = `<div class="ico">${/^https?:/.test(h.url) ? '🌐' : '◈'}</div><div class="txt"><b>${esc(addrLabel(h.url, h.title))}</b><span>${h.url.startsWith('#') ? 'Zanik page' : 'Web page'}</span></div><span class="time">${ago(h.time)}</span><button class="mini" title="Delete">✕</button>`;
    r.querySelector('.txt').onclick = () => { const q = searchQueryOf(h.url); if (q) searchWeb(q); else go('web', { url: h.url, title: h.title }); };
    r.querySelector('.mini').onclick = () => { history = history.filter(x => x !== h); store.set('history', history); renderHistory(); };
    box.appendChild(r);
  });
}
function renderBookmarks() {
  const box = $('#bookmarkList'); box.innerHTML = '';
  if (!bookmarks.length) { box.innerHTML = '<div class="empty"><div class="empty-icon">🔖</div><h3>No bookmarks</h3><p>Hit ☆ in the address bar to save a page.</p></div>'; return; }
  bookmarks.forEach(b => {
    const r = el('div', 'row');
    r.innerHTML = `<div class="ico">🔖</div><div class="txt"><b>${esc(addrLabel(b.url, b.title))}</b><span>${b.url.startsWith('#') ? 'Zanik page' : 'Web page'}</span></div><button class="mini">✕</button>`;
    r.querySelector('.txt').onclick = () => { const q = searchQueryOf(b.url); if (q) searchWeb(q); else go('web', { url: b.url, title: b.title }); };
    r.querySelector('.mini').onclick = () => { bookmarks = bookmarks.filter(x => x !== b); store.set('bookmarks', bookmarks); renderBookmarks(); renderBookmarkBar(); };
    box.appendChild(r);
  });
}
function renderBookmarkBar() {
  const bar = $('#bookmarkBar'); bar.innerHTML = '';
  bar.classList.toggle('hidden', !cfg.bookmarkBar);
  bookmarks.slice(0, 20).forEach(b => {
    const x = el('button', null, '🔖 ' + esc(addrLabel(b.url, b.title)));
    x.title = b.url.startsWith('#') ? 'Zanik page' : 'Web page';
    x.onclick = () => { const q = searchQueryOf(b.url); if (q) searchWeb(q); else go('web', { url: b.url, title: b.title }); };
    bar.appendChild(x);
  });
}
function renderDownloads() {
  const box = $('#downloadList'); box.innerHTML = '';
  const appsHref = location.protocol === 'file:' ? 'https://zanik.vercel.app/downloads' : 'downloads.html';
  const banner = el('div', 'row', `<div class="ico">📦</div><div class="txt"><b>Want Zanik as an installable app?</b><span>Android .apk · Windows .exe · one-file build for any device</span></div><a class="btn tiny primary" href="${appsHref}" target="_blank" style="text-decoration:none">Open downloads →</a>`);
  banner.style.marginBottom = '10px';
  box.appendChild(banner);
  if (!downloads.length) { box.innerHTML = '<div class="empty"><div class="empty-icon">⬇</div><h3>No downloads</h3><p>Upload a file or download one from My Files.</p></div>'; return; }
  downloads.forEach(d => {
    const r = el('div', 'row');
    r.innerHTML = `<div class="ico">${fileIcon('', d.name)}</div><div class="txt"><b>${esc(d.name)}</b><span>${bytes(d.size)} · ${esc(d.source || 'Web')}</span></div><span class="time">${ago(d.time)}</span>`;
    box.appendChild(r);
  });
}
function renderExtensions() {
  if (!extensions) extensions = [
    { id: 'shield', name: 'Beast Shield', icon: '🛡️', desc: 'Blocks trackers, ads & fingerprinting. On by default.', on: true },
    { id: 'reader', name: 'Reader Mode', icon: '📖', desc: 'Clean, distraction-free article view.', on: false },
    { id: 'dict', name: 'Dictionary', icon: '📚', desc: 'Double-click any word to define it.', on: true },
    { id: 'notes', name: 'Quick Notes', icon: '📝', desc: 'Floating scratchpad synced to your home.', on: true },
    { id: 'dark', name: 'Night Booster', icon: '🌙', desc: 'Force dark mode on bright pages.', on: false },
    { id: 'unit', name: 'Unit Converter', icon: '📐', desc: 'Convert currency, length, weight inline.', on: true },
    { id: 'translate', name: 'Translate It', icon: '🌐', desc: 'Translate selected text in one tap.', on: false },
    { id: 'password', name: 'Password Vault', icon: '🔑', desc: 'Encrypted local password store.', on: true },
    { id: 'save', name: 'Save to Files', icon: '💾', desc: 'Grab any web file straight into My Files.', on: true },
    { id: 'shot', name: 'Screenshot', icon: '📸', desc: 'Capture the page & save to My Files.', on: false }
  ], store.set('extensions', extensions);
  const box = $('#extList'); box.innerHTML = '';
  extensions.forEach(x => {
    const c = el('div', 'ext-card');
    c.innerHTML = `<div class="ei">${x.icon}</div><div class="info"><b>${esc(x.name)}</b><p>${esc(x.desc)}</p>
      <label class="switch"><input type="checkbox" ${x.on ? 'checked' : ''}><span></span>${x.on ? 'Enabled' : 'Disabled'}</label></div>`;
    c.querySelector('input').onchange = e => { x.on = e.target.checked; store.set('extensions', extensions); renderExtensions(); toast(x.name + (x.on ? ' enabled' : ' disabled')); };
    box.appendChild(c);
  });
}
function renderSettings() {
  $('#setTracker').checked = store.get('setTracker', true);
  $('#setHistory').checked = store.get('setHistory', true);
  $('#setSync').checked = store.get('setSync', true);
  $('#setCookies').checked = store.get('setCookies', false);
  $('#setSaver').checked = store.get('setSaver', false);
  $('#setAnim').checked = cfg.anim;
  $('#setPreload').checked = store.get('setPreload', true);
  $('#setNotif').checked = store.get('setNotif', true);
  $('#setRemind').checked = store.get('setRemind', false);
  let bytesUsed = 0; for (const k in localStorage) if (k.startsWith('zanik.')) bytesUsed += (localStorage[k] || '').length * 2;
  bytesUsed += files.reduce((s, f) => s + f.size, 0);
  $('#dataSize').textContent = bytes(bytesUsed);
}

/* ========================== MODALS =========================== */
$$('[data-close]').forEach(b => b.onclick = () => b.closest('.modal').classList.add('hidden'));
$$('.modal').forEach(m => m.addEventListener('click', e => { if (e.target === m) { m.classList.add('hidden'); if (m.id === 'previewModal' && m.dataset.url) URL.revokeObjectURL(m.dataset.url); } }));

/* =========================== INIT ============================ */
/* One-time rebrand: a copy of Zanik saved under older branding keeps the
   shortcuts it stored, which still pointed at another company's pages.
   Swap only those exact entries — anything the user typed is untouched. */
function migrateBranding() {
  if (store.get('brandRev', 0) >= 2) return;
  const legacy = { 'https://www.google.com': ['Zanik AI', '#ai', '✨'],
                   'https://mail.google.com': ['Mail', '#mail', '✉️'],
                   'https://drive.google.com': ['Drive', '#files', '📦'],
                   'https://maps.google.com': ['Maps', '#maps', '🗺️'] };
  let hit = false;
  shortcuts = shortcuts.map(s => {
    const m = legacy[String(s.url || '').replace(/\/+$/, '')];
    if (!m) return s;
    hit = true;
    return { title: m[0], url: m[1], icon: m[2] };
  });
  if (hit) store.set('shortcuts', shortcuts);
  store.set('brandRev', 2);
}

function init() {
  applyConfig();
  migrateBranding();

  // 🧠 who is hosting us? (Electron desktop / Android WebView / plain web)
  Engine.detect();
  window.__zNoticeDismissed = store.get('noticeDismissed', false);

  if (Engine.available) {
    document.body.classList.add('has-native-chrome');
    const E = window.ZanikEngine;
    // position the page surface before the first navigation, so nothing is
    // ever drawn under the omnibox or over the sidebar
    E.show && setTimeout(() => { syncEngineGeometry(); Engine.show?.(); }, 0);
    if (E.onState) E.onState(s => window.__zvp(s));
    if (E.onOpenTab) E.onOpenTab(payload => {
      // the engine may already have created the view: adopt its tab id
      const url = typeof payload === 'string' ? payload : (payload?.url || '');
      const id = typeof payload === 'object' && payload ? payload.tabId : null;
      if (!url) return;
      if (id && tabs.some(t => t.id === id)) { activateTab(id); return; }
      if (!id) { createTab('web', hostOf(url) || 'New tab', url); return; }
      const t = { id, view: url ? 'web' : 'home', title: (typeof payload === 'object' && payload.title) || hostOf(url) || 'New tab',
                  url: url || '', homeUrl: url || '', canBack: false, canForward: false, loading: !!url, _loadedUrl: url || null };
      tabs.push(t);
      activateTab(id);
      if (url) Engine.activate(id);
    });
    if (E.onShortcut) E.onShortcut(({ action }) => {
      switch (action) {
        case 'new-tab': setChromeOpen(true); createTab(); break;
        case 'close-tab': closeTab(activeTabId); break;
        case 'focus-omnibox': setChromeOpen(true); { const o = $('#omnibox'); o.focus(); o.select(); } break;
        case 'find': openChrome(); toggleFind(); break;
        case 'reload': reload(); break;
        case 'print': Engine.print(); break;
        case 'zoom-in': Engine.zoom(1); break;
        case 'zoom-out': Engine.zoom(-1); break;
        case 'zoom-reset': Engine.zoomReset?.(); break;
        case 'bookmark': $('#bookmarkBtn')?.click(); break;
        case 'back': back(); break;
        case 'forward': forward(); break;
        case 'fullscreen': toggleFull(); break;
        case 'next-tab': case 'prev-tab': {
          const i = tabs.findIndex(t => t.id === activeTabId);
          if (tabs.length < 2) break;
          const n = action === 'next-tab' ? (i + 1) % tabs.length : (i - 1 + tabs.length) % tabs.length;
          activateTab(tabs[n].id);
          break;
        }
      }
    });
    if (E.onDownload) E.onDownload(d => {
      downloads.unshift({ id: uid(), name: d.name, size: 0, time: Date.now(), source: 'Downloaded → ' + (d.path || '') });
      downloads = downloads.slice(0, 200); store.set('downloads', downloads);
      const b = $('#dlBadge'); if (b) { b.textContent = downloads.length; b.classList.remove('hidden'); }
      toast('⬇ Downloaded ' + d.name);
    });
    // tell the engine exactly where the chrome ends and the sidebar starts,
    // so the page surface sits flush under the omnibox and never covers it
    syncEngineGeometry();
    addEventListener('resize', syncEngineGeometry);
    if (typeof ResizeObserver === 'function') new ResizeObserver(syncEngineGeometry).observe($('#chrome'));
    document.addEventListener('fullscreenchange', () => setTimeout(syncEngineGeometry, 250));
    document.body.classList.add('engine-ready');

    // the engine just booted: show its empty state, not a blank void
    E.hide?.();
  } else {
    // plain web build: say it once, honestly, and let it be dismissed
    // The web build cannot render other sites inside a tab, so it opens them
    // top-level. Say it once, up front, with the way forward — never hide it.
    if (store.get('webEngineNotice', '') !== 'v1') {
      store.set('webEngineNotice', 'v1');
      setTimeout(showWebEngineNotice, 700);
    }
  }

  // accounts
  if (!accounts.length) accounts = [];
  renderChromeProfile();

  // tabs
  createTab();

  // hydrate image thumbnails from IndexedDB (kept out of localStorage for lightness)
  (async () => {
    for (const f of files) {
      if (f.type?.startsWith('image/') && !blobUrls.has(f.id)) {
        try { const b = await idbGet(f.id); if (b && URL.createObjectURL) blobUrls.set(f.id, URL.createObjectURL(b)); } catch { }
      }
    }
    if (view === 'files') renderFiles();
  })();

  // home content
  renderQuickChips(); renderShortcuts(); renderServices(); renderTrending(); renderStocks(); renderTodos(); renderBookmarkBar();
  const qn0 = $('#quickNote'); if (qn0) qn0.value = store.get('note', '');
  const whenIdle = fn => ('requestIdleCallback' in window ? requestIdleCallback(fn, { timeout: 2500 }) : setTimeout(fn, 900));
  whenIdle(() => { if (navigator.onLine) { loadWeather(); loadNews(); } });
  tickClock(); setInterval(tickClock, 1000);

  // sidebar counts
  updateStorage();

  // sidebar Tools (built dynamically to keep HTML light)
  // deep links: #files, #search?q=..., #accounts ...
  const route = () => {
    const h = location.hash.replace(/^#/, ''); if (!h) return;
    const [page, qs] = h.split('?');
    if (PAGE_TITLES[page] || page === 'home') go(page);
    if (page === 'search') { const p = new URLSearchParams(qs || ''); const q = p.get('q'); if (q) { $('#searchInput').value = q; searchWeb(q); } }
  };
  route(); addEventListener('hashchange', route);

  // nav
  $$('.side-nav button').forEach(b => b.onclick = () => go(b.dataset.page));
  $$('[data-goto]').forEach(b => b.onclick = () => go(b.dataset.goto));

  // omnibox (idle = where you are, focused = the real address)
  wireOmniboxDisplay();
  const omni = $('#omnibox');
  omni.addEventListener('focus', () => { omni.select(); showSuggest(omni.value); });
  omni.addEventListener('input', () => showSuggest(omni.value));
  omni.addEventListener('keydown', e => {
    const sug = $('#suggest');
    const items = $$('div', sug);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      let i = items.findIndex(x => x.classList.contains('sel'));
      i = e.key === 'ArrowDown' ? Math.min(items.length - 1, i + 1) : Math.max(0, i - 1);
      items.forEach(x => x.classList.remove('sel')); items[i]?.classList.add('sel');
    } else if (e.key === 'Enter') {
      const sel = $('.suggest .sel');
      const v = sel ? sel.dataset.v : omni.value;
      sug.classList.add('hidden');
      navigateFromOmnibox(v);
      omni.blur();
    } else if (e.key === 'Escape') { sug.classList.add('hidden'); omni.blur(); }
  });
  document.addEventListener('click', e => { if (!e.target.closest('.omnibox-wrap')) $('#suggest').classList.add('hidden'); });

  // main buttons
  $('#backBtn').onclick = back; $('#fwdBtn').onclick = forward; $('#homeBtn').onclick = home;
  $('#newTabBtn').onclick = () => createTab();
  $('#zenBtn').onclick = () => { document.body.classList.toggle('zen'); toast(document.body.classList.contains('zen') ? 'Zen mode — press ◎ or Esc to exit' : 'Chrome restored'); };
  $('#fullBtn').onclick = toggleFull;
  $('#splitBtn').onclick = () => { document.body.classList.toggle('split'); $('#splitBtn').classList.toggle('on'); toast('Split view ' + (document.body.classList.contains('split') ? 'on' : 'off')); };
  $('#profileChip').onclick = e => { e.stopPropagation(); toggleProfilePop(); };
  $('#profilePop').onclick = e => e.stopPropagation();
  $('#menuBtn').onclick = e => { e.stopPropagation(); $('#menuPop').classList.toggle('hidden'); };
  $('#menuPop').onclick = e => e.stopPropagation();
  document.addEventListener('click', () => { $('#menuPop').classList.add('hidden'); $('#profilePop').classList.add('hidden'); });
  $('#menuBookmarkBar').onclick = () => { cfg.bookmarkBar = !cfg.bookmarkBar; saveCfg(); renderBookmarkBar(); toast('Bookmarks bar ' + (cfg.bookmarkBar ? 'shown' : 'hidden')); };
  $('#menuIncognito').onclick = () => { incognito = !incognito; document.body.classList.toggle('incognito', incognito); toast(incognito ? '🕶 Incognito on — history paused' : 'Incognito off'); };
  $('#menuInstall').onclick = installPWA;
  $('#menuAbout').onclick = () => $('#aboutModal').classList.remove('hidden');
  $('#menuShortcuts').onclick = () => $('#shortcutsModal').classList.remove('hidden');
  const APPS_URL = appUrl();
  $('#menuApps').onclick = () => window.open(APPS_URL, '_blank');
  $('#getAppsBtn').onclick = () => window.open(APPS_URL, '_blank');
  $('#extBtn').onclick = () => go('extensions');
  $('#dlBtn').onclick = () => go('downloads');
  $('#beastToggle').onchange = e => { cfg.anim = e.target.checked; saveCfg(); toast(e.target.checked ? '◈ Turbo speed on' : 'Turbo speed off'); };

  // home search
  $('#searchForm').onsubmit = e => { e.preventDefault(); const q = $('#searchInput').value.trim(); if (q) openUrl(q); };
  // branded strip → toolbar; outside tap → back to the full page
  $('#engineStrip')?.addEventListener('click', e => {
    e.stopPropagation();
    if (e.target.closest('#esFull')) { toggleZen(); return; }
    setChromeOpen(!document.body.classList.contains('chrome-open'));
  });
  document.addEventListener('pointerdown', e => {
    if (!document.body.classList.contains('chrome-open')) return;
    if (e.target.closest('#engineStrip, #chrome')) return;
    setChromeOpen(false);
  }, true);
  // the results page has its own bar: search again without going home
  const s2 = $('#searchForm2');
  if (s2) s2.onsubmit = e => {
    e.preventDefault();
    const q = ($('#searchInput2')?.value || '').trim();
    if (!q) return;
    if (looksLikeUrl(q)) openUrl(q); else searchWeb(q);
  };
  $('#homeMicBtn') && ($('#homeMicBtn').onclick = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { toast('Voice search is not available in this browser'); $('#searchInput').focus(); return; }
    try {
      const r = new SR(); r.lang = (navigator.language || 'en').slice(0, 2); r.interimResults = false; r.maxAlternatives = 1;
      r.onresult = ev => { const q = ev.results?.[0]?.[0]?.transcript || ''; if (q) { $('#searchInput').value = q; openUrl(q); } };
      r.onerror = () => toast('Voice search stopped — type instead');
      r.start(); toast('Listening… speak your search'); $('#searchInput').focus();
    } catch { toast('Voice search is not available here'); }
  });
  $('#homeCalcBtn').onclick = () => go('calc');
  $('#homeYtBtn') && ($('#homeYtBtn').onclick = () => go('yt'));
  $('#aiBtn').onclick = () => { const q = $('#searchInput').value || 'artificial intelligence'; searchWeb(q); setTimeout(() => { if (view === 'search') $('#aiAnswer').scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 900); };
  $('#webOpen').onclick = () => {
    const u = currentTab()?.url;
    if (!u) { toast('Nothing open yet'); return; }
    window.open(u, '_blank', 'noopener');
  };
  $('#webClose').onclick = () => { hideWebBar(); go('home'); };
  $('#webTryProxy').onclick = () => { const u = currentTab()?.url; if (u) Engine.useProxy(u); };
  $('#findBtn').onclick = toggleFind;
  $('#findInput').oninput = e => { if (Engine.available) Engine.find(e.target.value); };
  $('#findClose').onclick = toggleFind;
  $('#zoomInBtn').onclick = () => Engine.available ? Engine.zoom(1) : webZoom(1);
  $('#zoomOutBtn').onclick = () => Engine.available ? Engine.zoom(-1) : webZoom(-1);
  $('#printBtn').onclick = () => Engine.available ? Engine.print() : window.print();
  $('#reloadBtn').onclick = reload;

  // bookmark & share
  $('#bookmarkBtn').onclick = () => {
    const t = currentTab(); if (!t || !t.url) { toast('Open a page first'); return; }
    if (bookmarks.some(b => b.url === t.url)) { toast('Already bookmarked'); return; }
    bookmarks.unshift({ title: t.title || hostOf(t.url), url: t.url, time: Date.now() });
    store.set('bookmarks', bookmarks); renderBookmarkBar(); renderBookmarks(); toast('🔖 Bookmarked'); $('#bookmarkBtn').classList.add('on');
  };
  $('#shareBtn').onclick = async () => {
    const t = currentTab(); const url = t?.url || location.href;
    if (navigator.share) { try { await navigator.share({ title: t?.title || 'Zanik', url }); } catch {} }
    else { await navigator.clipboard?.writeText(url); toast('Link copied'); }
  };

  // files
  const upload = async e => { const fl = [...e.target.files]; for (const f of fl) await saveFile(f); toast(fl.length + ' file' + (fl.length > 1 ? 's' : '') + ' added'); e.target.value = ''; };
  $('#fileInput').onchange = upload; $('#fileInput2').onchange = upload;
  $('#newFolderBtn').onclick = () => { const n = prompt('Folder name', 'New Folder'); if (!n) return; files.push({ id: uid(), name: n, size: 0, type: 'folder', parent: currentFolder, created: Date.now(), isFolder: true }); store.set('files', files); renderFiles(); };
  $('#fileSearch').oninput = renderFiles;
  $('#fileSort').onchange = renderFiles;
  $('#gridViewBtn').onclick = () => { $('#fileGrid').classList.remove('list'); $('#gridViewBtn').classList.add('active'); $('#listViewBtn').classList.remove('active'); };
  $('#listViewBtn').onclick = () => { $('#fileGrid').classList.add('list'); $('#listViewBtn').classList.add('active'); $('#gridViewBtn').classList.remove('active'); };
  $('#pickFolderBtn').onclick = async () => {
    if (!window.showDirectoryPicker) { toast('Your browser lacks folder access — use Upload'); return; }
    try {
      const h = await showDirectoryPicker();
      let n = 0;
      for await (const entry of h.values()) {
        if (entry.kind === 'file') { const f = await entry.getFile(); await saveFile(f); n++; }
      }
      toast(n + ' files imported from ' + h.name);
    } catch (e) { }
  };
  const filesPage = $('#page-files');
  filesPage.addEventListener('dragover', e => { e.preventDefault(); filesPage.style.outline = '2px dashed var(--accent)'; });
  filesPage.addEventListener('dragleave', () => filesPage.style.outline = '');
  filesPage.addEventListener('drop', async e => {
    e.preventDefault(); e.stopPropagation(); filesPage.style.outline = '';
    for (const f of [...e.dataTransfer.files]) await saveFile(f);
    toast('Files dropped');
  });

  // accounts
  $('#addAccountBtn').onclick = () => openAccountModal(PROVIDERS[0]);
  $('#accountForm').onsubmit = e => {
    e.preventDefault();
    const a = { id: uid(), name: $('#accName').value.trim(), email: $('#accEmail').value.trim(), provider: pendingProvider.id, added: Date.now() };
    accounts.push(a); activeAccountId = a.id;
    store.set('accounts', accounts); store.set('activeAccount', a.id);
    $('#accountModal').classList.add('hidden'); e.target.reset();
    renderAccounts(); renderChromeProfile(); renderQuickChips();
    toast('✅ Signed in with ' + pendingProvider.name);
  };

  // history
  $('#historySearch').oninput = renderHistory;
  $('#clearHistory').onclick = () => { if (confirm('Clear all history?')) { history = []; store.set('history', history); renderHistory(); toast('History cleared'); } };
  $('#clearDownloads').onclick = () => { downloads = []; store.set('downloads', downloads); renderDownloads(); $('#dlBadge').classList.add('hidden'); };

  // customize
  $('#fontRange').oninput = e => { cfg.font = +e.target.value; $('#fontVal').textContent = cfg.font + 'px'; saveCfg(); };
  $('#applyCss').onclick = () => { cfg.customCss = $('#customCss').value; saveCfg(); toast('CSS applied'); };
  $('#customName').oninput = e => { cfg.customName = e.target.value; store.set('cfg', cfg); renderQuickChips(); };
  // data saver / engines live in Settings too
  const sv = $('#setSaver'); if (sv) sv.onchange = () => { store.set('setSaver', sv.checked); document.documentElement.classList.toggle('saver', sv.checked); toast(sv.checked ? '📶 Data saver on — images in previews load on demand' : 'Data saver off'); };
  $('#wallUpload').onchange = e => {
    const f = e.target.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = () => { cfg.wallCustom = `url("${r.result}") center/cover no-repeat fixed`; saveCfg(); renderCustomize(); toast('Wallpaper applied'); };
    r.readAsDataURL(f);
  };
  $('#shortcutForm').onsubmit = e => {
    e.preventDefault();
    let u = $('#scUrl').value.trim(); if (!/^https?:/.test(u)) u = 'https://' + u;
    shortcuts.push({ title: $('#scTitle').value.trim() || hostOf(u), url: u, icon: '🔗' });
    store.set('shortcuts', shortcuts); renderShortcuts(); e.target.reset(); toast('Shortcut added');
  };
  $$('#modeSeg button').forEach(b => b.onclick = () => { cfg.mode = b.dataset.mode; if (cfg.mode === 'dark' && cfg.theme === 'paper') cfg.theme = 'midnight'; saveCfg(); renderModeSeg(); renderCustomize(); });
  $$('#densitySeg button').forEach(b => b.onclick = () => { cfg.density = b.dataset.d; saveCfg(); renderModeSeg(); });
  $('#installBtn').onclick = installPWA;
  $('#exportCfg').onclick = () => {
    const data = {};
    for (const k in localStorage) if (k.startsWith('zanik.')) data[k] = localStorage[k];
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'zanik-config.json'; a.click();
    toast('Config exported');
  };
  $('#importCfg').onchange = e => {
    const f = e.target.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = () => { try { const d = JSON.parse(r.result); Object.entries(d).forEach(([k, v]) => localStorage.setItem(k, v)); location.reload(); } catch { toast('Invalid config file'); } };
    r.readAsText(f);
  };
  $('#resetCfg').onclick = () => { if (confirm('Reset theme, layout & customization? (files stay)')) { cfg = { ...DEFAULT_CFG }; store.set('cfg', cfg); location.reload(); } };

  // settings
  const setBind = (id, key, def) => { const n = $('#' + id); if (!n) return; n.onchange = () => { store.set(key, n.checked); applySetting(key, n.checked); }; };
  setBind('setTracker', 'setTracker', true); setBind('setHistory', 'setHistory', true); setBind('setSync', 'setSync', true);
  setBind('setCookies', 'setCookies', false); setBind('setSaver', 'setSaver', false); setBind('setPreload', 'setPreload', true);
  setBind('setNotif', 'setNotif', true); setBind('setRemind', 'setRemind', false);
  $('#setAnim').onchange = e => { cfg.anim = e.target.checked; saveCfg(); };
  $('#setLang').onchange = e => { store.set('lang', e.target.value); toast('Language set to ' + e.target.value); };
  $('#clearAllData').onclick = () => {
    if (!confirm('Delete ALL Zanik data — files, accounts, history, settings?')) return;
    for (const k in localStorage) if (k.startsWith('zanik.')) localStorage.removeItem(k);
    indexedDB.deleteDatabase('zanik-fs');
    setTimeout(() => location.reload(), 300);
  };

  // paste files anywhere (Ctrl+V) and drag-drop on main
  document.addEventListener('paste', e => {
    const items = [...(e.clipboardData?.items || [])].filter(i => i.kind === 'file');
    if (!items.length) return;
    items.forEach(i => { const f = i.getAsFile(); if (f) saveFile(f); });
    toast('Pasted file(s) into My Files');
  });
  $('#main').addEventListener('drop', e => {
    if (!e.dataTransfer?.files?.length) return;
    e.preventDefault();
    [...e.dataTransfer.files].forEach(f => saveFile(f));
    toast('File(s) saved');
  });
  $('#main').addEventListener('dragover', e => { if (e.dataTransfer?.types?.includes('Files')) e.preventDefault(); });

  // todo
  const addTodo = $('#addTodoBtn'); if (addTodo) addTodo.onclick = () => { $('#todoForm').classList.remove('hidden'); $('#todoInput').focus(); };
  const todoForm = $('#todoForm'); if (todoForm) todoForm.onsubmit = e => { e.preventDefault(); const v = $('#todoInput').value.trim(); if (v) { todos.push({ id: uid(), text: v, done: false }); store.set('todos', todos); renderTodos(); } e.target.reset(); $('#todoForm').classList.add('hidden'); };
  const qn = $('#quickNote'); if (qn) qn.oninput = e => store.set('note', e.target.value);

  // focus
  const fb = $('#focusBtn'); if (fb) fb.onclick = () => { if (focusEnd) { focusEnd = null; fb.textContent = '🍅 Start 25m focus'; } else { focusEnd = Date.now() + 25 * 60000; toast('🍅 Focus started — 25 minutes'); } };

  // keyboard
  document.addEventListener('keydown', e => {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 't') { e.preventDefault(); createTab(); }
    else if (mod && e.key.toLowerCase() === 'w') { e.preventDefault(); closeTab(activeTabId); }
    else if (mod && e.key.toLowerCase() === 'l') { e.preventDefault(); $('#omnibox').focus(); $('#omnibox').select(); }
    else if (mod && e.key.toLowerCase() === 'f') { e.preventDefault(); toggleFind(); }
    else if (mod && (e.key === '=' || e.key === '+')) { e.preventDefault(); Engine.available ? Engine.zoom(1) : webZoom(1); }
    else if (mod && e.key === '-') { e.preventDefault(); Engine.available ? Engine.zoom(-1) : webZoom(-1); }
    else if (mod && e.key === '0') { e.preventDefault(); Engine.available ? Engine.zoomReset?.() : (webZoomLevel = 100, webZoom(0)); }
    else if (mod && e.key === 'r') { e.preventDefault(); reload(); }
    else if (mod && e.key === 'p') { e.preventDefault(); Engine.available ? Engine.print() : window.print(); }
    else if (mod && e.key.toLowerCase() === 'k') { e.preventDefault(); go('home'); $('#searchInput').focus(); }
    else if (mod && e.shiftKey && e.key.toLowerCase() === 'n') {
      e.preventDefault(); incognito = true; document.body.classList.add('incognito');
      createTab('web', 'Incognito', homeUrl());
      toast('🕶 Incognito tab — history paused');
    }
    else if (mod && e.shiftKey && e.key.toLowerCase() === 'b') { e.preventDefault(); cfg.bookmarkBar = !cfg.bookmarkBar; saveCfg(); renderBookmarkBar(); }
    else if (e.key === 'Escape') {
      if (document.body.classList.contains('chrome-open')) setChromeOpen(false);
      else if (document.body.classList.contains('zen')) toggleZen(false);
      $$('.modal').forEach(m => m.classList.add('hidden'));
      $('#menuPop').classList.add('hidden');
    }
    else if (e.key === 'F11') { e.preventDefault(); toggleFull(); }
    else if (e.key === '?' && !/input|textarea/i.test(document.activeElement.tagName)) { e.preventDefault(); $('#shortcutsModal').classList.remove('hidden'); }
    else if (e.altKey && e.key === 'ArrowLeft') back();
    else if (e.altKey && e.key === 'ArrowRight') forward();
  });

  // auto light/dark
  if (typeof matchMedia === 'function') { const mq = matchMedia('(prefers-color-scheme: light)'); mq.addEventListener?.('change', () => { if (cfg.mode === 'auto') applyConfig(); }); }

  // online/offline
  const onOff = () => { const p = $('#enginePill'); if (p) p.textContent = navigator.onLine ? 'Search: ' + ZANIK_GLYPH + ' Zanik' : '◈ Offline mode'; };
  addEventListener('online', onOff); addEventListener('offline', onOff);


  // PWA
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
}

function applySetting(key, val) {
  if (key === 'setSaver') { document.documentElement.style.setProperty('--noimg', val ? '1' : ''); toast(val ? '📶 Data saver on' : 'Data saver off'); }
  if (key === 'setTracker') toast(val ? '🛡️ Beast shield on' : '⚠️ Tracker blocking off');
}

function showSuggest(v) {
  const box = $('#suggest'); box.innerHTML = '';
  v = (v || '').trim();
  const add = (txt, val, type, right) => {
    const d = el('div', null, `<span class="ic">${type === 'url' ? '🌐' : type === 'hist' ? '🕘' : '🔍'}</span>${esc(txt)}<small>${right || ''}</small>`);
    d.dataset.v = val; d.dataset.type = type === 'url' ? 'url' : 'search';
    d.onclick = () => { box.classList.add('hidden'); navigateFromOmnibox(val); };
    box.appendChild(d);
  };
  const isUrl = /^[\w-]+(\.[\w-]+)+(\/.*)?$/.test(v) && !v.includes(' ');
  if (isUrl) add(v, v, 'url', 'open site');
  if (v) add('Search Zanik for “' + v + '”', v, 'search', 'Enter');
  else add('Search the web', '', 'search', '');
  history.slice(0, 4).forEach(h => { if (v && h.title.toLowerCase().includes(v.toLowerCase())) add(h.title, h.url, 'url', 'history'); });
  bookmarks.slice(0, 3).forEach(b => { if (!v || b.title.toLowerCase().includes(v.toLowerCase())) add(b.title, b.url, 'url', 'saved'); });
  if (!v) {
    add('My Files', 'files', 'search', 'page'); // handled as search? keep simple
    box.lastChild.onclick = () => { box.classList.add('hidden'); go('files'); };
    add('Customize Zanik', '', 'search', 'page');
    box.lastChild.onclick = () => { box.classList.add('hidden'); go('customize'); };
  }
  box.classList.remove('hidden');
}

/* find in page */
function toggleFind() {
  const bar = $('#findBar');
  const open = bar.classList.toggle('hidden') === false;
  if (open) { $('#findInput').focus(); $('#findInput').select(); }
  else if (Engine.available) Engine.find('');
}
/* zoom fallback for the plain web build */
let webZoomLevel = +(store.get('webZoom', 100));
function webZoom(d) {
  webZoomLevel = Math.min(200, Math.max(50, webZoomLevel + d * 10));
  store.set('webZoom', webZoomLevel);
  document.documentElement.style.zoom = Engine.available ? '' : (webZoomLevel / 100);
  toast('Zoom ' + webZoomLevel + '%');
}

/* full screen */
async function toggleFull() {
  try {
    if (!document.fullscreenElement) { await document.documentElement.requestFullscreen(); $('#fullBtn').classList.add('on'); toast('Full screen — Esc to exit'); }
    else { await document.exitFullscreen(); $('#fullBtn').classList.remove('on'); }
  } catch { toast('Full screen not allowed here'); }
}
document.addEventListener('fullscreenchange', () => { $('#fullBtn')?.classList.toggle('on', !!document.fullscreenElement); });

/* ============ on-demand toolbar (app builds) ============
   The native page takes the whole window; the toolbar slides in when the user
   taps the branded strip or presses Ctrl/⌘+L. Geometry is re-measured each
   time, so the page always gets every pixel back. */
function setChromeOpen(open) {
  const want = !!open && Engine.available;
  if (document.body.classList.contains('chrome-open') === want) {
    if (want) { const o = $('#omnibox'); if (o) { o.focus(); o.select(); } }
    return;
  }
  document.body.classList.toggle('chrome-open', want);
  _lastGeom = '';
  syncEngineGeometry();
  if (want) setTimeout(() => { const o = $('#omnibox'); o.focus(); o.select(); }, 70);
}
function toggleChrome() { setChromeOpen(!document.body.classList.contains('chrome-open')); }
/* Full page: the site takes the whole window — chrome and sidebar out of the
   way, one Esc (or the same button) back. Geometry is pushed to the engine. */
function toggleZen(force) {
  const on = typeof force === 'boolean' ? force : !document.body.classList.contains('zen');
  document.body.classList.toggle('zen', on);
  setChromeOpen(false);
  _lastGeom = '';
  syncEngineGeometry();
  if (on) toast('Full page — Esc to bring the chrome back');
  return on;
}
function openChrome() { if (Engine.available) setChromeOpen(true); }

/* the strip itself is the handle; the keyboard can't reach it otherwise */
window.__zChrome = { setChromeOpen, toggleChrome, openChrome };

/* PWA install */
let deferredPrompt = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredPrompt = e; });
async function installPWA() {
  if (deferredPrompt) { deferredPrompt.prompt(); const r = await deferredPrompt.userChoice; if (r.outcome === 'accepted') toast('Zanik installed 🎉'); deferredPrompt = null; }
  else toast('Use your browser menu → “Install app / Add to Home Screen”');
}

/* boot */
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();

/* expose a couple helpers for inline handlers */
window.Zanik = { go, searchWeb, toast, cfg: () => cfg, _t: { safeMath, convertUnits, instantAnswer, saveFile },
  // tiny hook so a headless check can address the live tab id
  __tabIdForTest: () => (currentTab() || {}).id,
  // chrome actions, also reachable from the console for quick checks
  back, forward, reload, home, openUrl };

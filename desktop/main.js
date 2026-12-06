/* =====================================================================
   ZANIK DESKTOP — a real multi-tab browser
   ---------------------------------------------------------------------
   The Zanik UI (HTML/CSS/JS) is the *chrome*. Every tab gets its own
   Chromium renderer (WebContentsView), so:
     • sites that refuse iframes (Google, YouTube, X, GitHub…) load fine
     • tabs are fully independent: separate history, separate scroll state
     • back / forward / reload / home use the real navigation stack
     • the address bar drives the engine directly
     • downloads go to the OS Downloads folder and are reported to Zanik
   There is no iframe, no proxy window and no fake loading state anywhere.
   ===================================================================== */
import {
  app, BrowserWindow, WebContentsView, ipcMain, shell, session,
  Menu, nativeTheme
} from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const ONLINE_URL = 'https://zanik.vercel.app/';
const LOCAL_FILE = path.join(__dirname, 'web', 'index.html');
const useLocal = fs.existsSync(LOCAL_FILE);
const UI_URL = useLocal ? 'file://' + LOCAL_FILE.replace(/\\/g, '/') : ONLINE_URL;

// Electron loads preloads as CommonJS; package.json is ESM, so the file
// that only bridges the engine is .cjs on purpose.
const CHROME_PRELOAD = path.join(__dirname, 'preload.cjs');

let win = null;                 // the window that hosts the chrome + page views
let chromeTop = 130;            // where the page surface starts (from the UI)
let chromeSide = 0;             // sidebar width (from the UI)
let activeTabId = null;
const views = new Map();        // tabId -> WebContentsView, in tab order
const filtered = new Map();     // tabId -> blocked request count

/* ----------------------------------------------------------- window */
function createWindow() {
  win = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 380,
    minHeight: 560,
    backgroundColor: '#0b0f1a',
    title: 'Zanik — Beast Browser',
    icon: path.join(__dirname, 'icon.png'),
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: CHROME_PRELOAD,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: true,
      webviewTag: false
    }
  });
  win.once('ready-to-show', () => win.show());
  win.loadURL(UI_URL);
  win.setMenuBarVisibility(false);
  win.webContents.on('did-finish-load', () => send('zvp:ready', true));

  // the chrome itself never navigates away from Zanik
  win.webContents.on('will-navigate', (e, target) => {
    if (!target.startsWith(UI_URL.split('#')[0])) {
      e.preventDefault();
      if (/^https?:/i.test(target)) openTabFor(target);
      else if (/^[a-z]+:/i.test(target)) shell.openExternal(target);
    }
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) openTabFor(url);
    else if (/^[a-z]+:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  for (const ev of ['resize', 'maximize', 'unmaximize', 'enter-full-screen', 'leave-full-screen', 'restore']) {
    win.on(ev, layout);
  }
  win.on('closed', () => { win = null; });
}

function send(channel, payload) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
}

/* ------------------------------------------- one real renderer per tab */
function pageSession() {
  return session.fromPartition('persist:zanik');
}

function createView(tabId, url, activate = true) {
  const view = new WebContentsView({
    webPreferences: {
      session: pageSession(),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      spellcheck: true,
      backgroundThrottling: true
    }
  });
  views.set(tabId, view);
  filtered.set(tabId, 0);
  if (win) win.contentView.addChildView(view);

  const wc = view.webContents;
  wc.setUserAgent(wc.getUserAgent()
    .replace(/Electron\/[\d.]+\s?/, '')
    .replace(/\sZanik\/[\d.]+/, ''));

  const canBack = () => wc.navigationHistory ? wc.navigationHistory.canGoBack() : wc.canGoBack();
  const canForward = () => wc.navigationHistory ? wc.navigationHistory.canGoForward() : wc.canGoForward();

  const report = (extra = {}) => {
    send('zvp:state', {
      tabId,
      url: wc.getURL(),
      title: wc.getTitle() || '',
      favicon: wc.getURL(),
      loading: wc.isLoading(),
      canBack: canBack(),
      canForward: canForward(),
      secure: String(wc.getURL()).startsWith('https://'),
      filtered: filtered.get(tabId) || 0,
      ...extra
    });
  };

  wc.on('did-start-loading', () => report());
  wc.on('did-stop-loading', () => report());
  wc.on('did-start-navigation', (_e, _url, _ip, isMain) => { if (isMain) filtered.set(tabId, 0); });
  wc.on('did-navigate', () => report());
  wc.on('did-navigate-in-page', () => report());
  wc.on('page-title-updated', (_e, title) => report({ title }));
  wc.on('did-fail-load', (_e, code, desc, failedUrl, isMainFrame) => {
    if (!isMainFrame || code === -3) return;                 // -3 = user aborted
    report({ error: { code, desc, url: failedUrl } });
  });
  wc.on('render-process-gone', () => {
    report({ crashed: true, error: { code: 0, desc: 'The page crashed. Reload to try again.', url: wc.getURL() } });
  });

  // target=_blank / window.open → a real new Zanik tab
  wc.setWindowOpenHandler(({ url: target }) => {
    if (/^https?:/i.test(target)) openTabFor(target, false);
    else if (/^[a-z]+:/i.test(target)) shell.openExternal(target);
    return { action: 'deny' };
  });

  // hand non-web schemes to the OS instead of breaking the tab
  wc.on('will-navigate', (e, target) => {
    if (!/^(https?|file|about|data|blob|chrome-error):/i.test(target)) {
      e.preventDefault();
      shell.openExternal(target);
    }
  });

  // Browser shortcuts keep working while a page has focus — exactly like
  // Chrome: Zanik's chrome receives them instead of the page.
  wc.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    const mod = input.control || input.meta;
    const k = (input.key || '').toLowerCase();
    const send = (action) => { event.preventDefault(); win?.webContents.send('zvp:shortcut', { action }); };
    if (mod && k === 't') return send('new-tab');
    if (mod && k === 'w') return send('close-tab');
    if (mod && k === 'l') return send('focus-omnibox');
    if (mod && k === 'f') return send('find');
    if (mod && k === 'r') return send('reload');
    if (mod && k === 'p') return send('print');
    if (mod && (k === '=' || k === '+')) return send('zoom-in');
    if (mod && k === '-') return send('zoom-out');
    if (mod && k === '0') return send('zoom-reset');
    if (mod && k === 'd') return send('bookmark');
    if (mod && input.shift && k === 'tab') return send('prev-tab');
    if (mod && k === 'tab') return send('next-tab');
    if (input.key === 'F5') return send('reload');
    if (input.key === 'F11') return send('fullscreen');
    if (input.alt && input.key === 'ArrowLeft') return send('back');
    if (input.alt && input.key === 'ArrowRight') return send('forward');
  });

  const target = url && url !== 'about:blank' ? url : 'about:blank';
  wc.loadURL(target).catch(() => { });
  if (activate) setActive(tabId);
  layout();
  return view;
}

/* a tab requested by a page (target=_blank, window.open) or by the UI */
function openTabFor(url, focus = true) {
  const tabId = 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  createView(tabId, url, focus);
  send('zvp:open-tab', { tabId, url });
  return tabId;
}

/* ------------------------------------------------------------- layout */
function layout() {
  if (!win || win.isDestroyed()) return;
  const { width, height } = win.getContentBounds();
  const top = Math.max(0, Math.min(chromeTop, height));
  const side = Math.max(0, Math.min(chromeSide, width));
  for (const [tabId, view] of views) {
    const on = tabId === activeTabId;
    try { view.setVisible(on); } catch { }
    if (!on) continue;
    view.setBounds({
      x: side,
      y: top,
      width: Math.max(0, width - side),
      height: Math.max(0, height - top)
    });
  }
}

function setActive(tabId) {
  if (!views.has(tabId)) return;
  activeTabId = tabId;
  layout();
  report(tabId);
}

function report(tabId) {
  const v = views.get(tabId);
  if (!v) return;
  const wc = v.webContents;
  const h = wc.navigationHistory;
  send('zvp:state', {
    tabId,
    url: wc.getURL(),
    title: wc.getTitle() || '',
    loading: wc.isLoading(),
    canBack: h ? h.canGoBack() : wc.canGoBack(),
    canForward: h ? h.canGoForward() : wc.canGoForward(),
    secure: String(wc.getURL()).startsWith('https://'),
    filtered: filtered.get(tabId) || 0
  });
}

/* --------------------------------------------------------------- IPC */
ipcMain.handle('zvp:open', (_e, { tabId, url }) => {
  const existing = views.get(tabId);
  if (existing) {
    setActive(tabId);
    if (url && url !== 'about:blank' && existing.webContents.getURL() !== url) {
      existing.webContents.loadURL(url).catch(() => { });
    }
    return true;
  }
  createView(tabId, url, true);
  return true;
});

ipcMain.handle('zvp:activate', (_e, { tabId }) => {
  setActive(tabId);
  return !!views.get(tabId);
});

ipcMain.handle('zvp:close', (_e, { tabId }) => {
  const v = views.get(tabId);
  if (v) {
    try { win?.contentView.removeChildView(v); } catch { }
    try { v.webContents.close(); } catch { }
    views.delete(tabId);
    filtered.delete(tabId);
  }
  if (activeTabId === tabId) {
    activeTabId = null;
    const next = [...views.keys()][0];
    if (next) setActive(next);
  }
  return true;
});

ipcMain.handle('zvp:back', (_e, { tabId }) => {
  const wc = views.get(tabId)?.webContents;
  if (!wc) return false;
  const h = wc.navigationHistory;
  if (h ? h.canGoBack() : wc.canGoBack()) { h ? h.goBack() : wc.goBack(); return true; }
  return false;
});

ipcMain.handle('zvp:forward', (_e, { tabId }) => {
  const wc = views.get(tabId)?.webContents;
  if (!wc) return false;
  const h = wc.navigationHistory;
  if (h ? h.canGoForward() : wc.canGoForward()) { h ? h.goForward() : wc.goForward(); return true; }
  return false;
});

/* the reload button doubles as Stop while a page is loading, like Chrome */
ipcMain.handle('zvp:reload', (_e, { tabId }) => {
  const wc = views.get(tabId)?.webContents;
  if (!wc) return false;
  if (wc.isLoading()) wc.stop();
  else wc.reload();
  return true;
});

ipcMain.handle('zvp:stop', (_e, { tabId }) => {
  views.get(tabId)?.webContents.stop();
  return true;
});

ipcMain.handle('zvp:find', (_e, { text }) => {
  const wc = views.get(activeTabId)?.webContents;
  if (!wc) return 0;
  if (!text) { wc.stopFindInPage('clearSelection'); return 0; }
  return new Promise(resolve => {
    let settled = false;
    const done = (n) => { if (settled) return; settled = true; resolve(n); };
    wc.once('found-in-page', (_e2, res) => done(res.matches || 0));
    wc.findInPage(text, { findNext: false });
    setTimeout(() => done(0), 800);
  });
});

ipcMain.handle('zvp:zoom', (_e, { delta }) => {
  const wc = views.get(activeTabId)?.webContents;
  if (!wc) return 100;
  // Chromium zoom levels are whole steps of 1.2x: level 0 = 100 %, 1 = 120 %
  const lvl = Math.max(-3, Math.min(5, Math.round(wc.getZoomLevel() || 0) + (delta > 0 ? 1 : -1)));
  wc.setZoomLevel(lvl);
  return Math.round(Math.pow(1.2, lvl) * 100);
});

ipcMain.handle('zvp:zoom-reset', () => {
  const wc = views.get(activeTabId)?.webContents;
  if (!wc) return 100;
  wc.setZoomLevel(0);
  return 100;
});

ipcMain.handle('zvp:print', () => {
  const wc = views.get(activeTabId)?.webContents;
  if (!wc) return false;
  wc.print({ silent: false, printBackground: true });
  return true;
});

/* reader mode: the page as clean text, in its own tab */
ipcMain.handle('zvp:proxy', (_e, { url }) => {
  if (!url) return false;
  openTabFor('https://r.jina.ai/' + url, true);
  return true;
});

ipcMain.handle('zvp:hide', () => {
  for (const v of views.values()) { try { v.setVisible(false); } catch { } }
  return true;
});

ipcMain.handle('zvp:show', () => { layout(); return true; });

/* the UI reports the exact chrome geometry (omnibox row + sidebar width) */
ipcMain.on('zvp:chrome', (_e, { top, side }) => {
  if (Number.isFinite(top)) chromeTop = Math.max(0, Math.round(top));
  if (Number.isFinite(side)) chromeSide = Math.max(0, Math.round(side));
  layout();
});

/* ----------------------------------------------------------- startup */
app.whenReady().then(() => {
  nativeTheme.themeSource = 'dark';

  const ses = pageSession();
  ses.setPermissionRequestHandler((_wc, permission, cb) => {
    cb(['fullscreen', 'clipboard-read', 'clipboard-sanitized-write', 'notifications', 'media', 'geolocation', 'midi'].includes(permission));
  });
  // downloads land in the OS Downloads folder; Zanik gets told about it.
  // Registered once on the shared session — every tab uses the same one.
  ses.on('will-download', (_e, item) => {
    const name = item.getFilename();
    const saveTo = path.join(app.getPath('downloads'), name);
    item.setSavePath(saveTo);
    item.once('done', (_ev, state) => {
      send('zvp:download', { name, path: saveTo, state, size: item.getTotalBytes() });
    });
  });

  // a light shield: trackers/ads never leave the machine
  ses.webRequest.onBeforeRequest({ urls: ['*://*/*'] }, (details, cb) => {
    const blocked = /(doubleclick|googlesyndication|googleadservices|adservice\.google|scorecardresearch|quantserve|taboola|outbrain|criteo|hotjar|fullstory|facebook\.net\/.*\/tr)\b/i.test(details.url);
    cb({ cancel: blocked });
  });
  try { ses.setSpellCheckerLanguages(['en-US']); } catch { }

  Menu.setApplicationMenu(null);
  createWindow();
  app.on('activate', () => { if (!win) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('before-quit', () => {
  for (const v of views.values()) { try { v.webContents.close(); } catch { } }
  views.clear();
});

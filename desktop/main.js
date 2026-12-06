/* Zanik Desktop — Electron main process
 * Loads the bundled browser (app.asar / web/) inside a native window.
 */
'use strict';
const { app, BrowserWindow, shell, Menu, dialog, session } = require('electron');
const path = require('path');

const APP_URL = 'https://zanik.vercel.app/';
const LOCAL = path.join(__dirname, 'web', 'index.html');
const useLocal = require('fs').existsSync(LOCAL);

let win = null;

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
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
      webviewTag: false
    }
  });

  // open target=_blank & external links in the system browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  const start = useLocal ? 'file://' + LOCAL.replace(/\\/g, '/') : APP_URL;

  // Online-first, offline fallback to the bundled copy (or the reverse if no local copy)
  win.webContents.on('did-fail-load', (_e, code, desc, url, isMainFrame) => {
    if (!isMainFrame) return;
    if (url.startsWith('https://')) {
      if (useLocal) win.loadURL('file://' + LOCAL.replace(/\\/g, '/'));
      else win.webContents.session.clearStorageData().then(() => showOffline());
    }
  });

  win.loadURL(start);
  win.on('closed', () => { win = null; });
}

function showOffline() {
  const html = `<html><body style="background:#0b0f1a;color:#e8edf7;font-family:system-ui;display:grid;place-items:center;height:100vh;margin:0">
    <div style="text-align:center"><div style="font-size:54px">⚡</div>
    <h2 style="margin:10px 0">Zanik is offline</h2>
    <p style="color:#93a4c0">Connect to the internet and restart the app.</p></div></body></html>`;
  win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
}

app.whenReady().then(() => {
  // permissions the browser deliberately denies
  session.defaultSession.setPermissionRequestHandler((_wc, perm, cb) => {
    cb(['fullscreen', 'clipboard-read', 'clipboard-sanitized-write', 'notifications', 'media'].includes(perm));
  });
  if (!process.argv.includes('--no-menu')) Menu.setApplicationMenu(null);
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

// security: don't allow navigation to file:// from remote content
app.on('web-contents-created', (_e, contents) => {
  contents.on('will-navigate', (ev, url) => {
    const ok = url.startsWith('file://') || url.startsWith('https://zanik.vercel.app') || url.startsWith('https://www.google.com') || url.includes('vercel.app');
    if (!ok) { ev.preventDefault(); shell.openExternal(url); }
  });
});

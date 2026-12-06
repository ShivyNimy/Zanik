/* =====================================================================
   Zanik desktop preload — the only bridge between the Zanik UI and the
   native engine. Loaded by Electron as a CommonJS preload, so it stays
   `require`-based even though the app itself is an ES module.
   ===================================================================== */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('ZanikEngine', {
  platform: 'desktop',
  version: 1,

  open: (tabId, url) => ipcRenderer.invoke('zvp:open', { tabId, url }),
  activate: (tabId) => ipcRenderer.invoke('zvp:activate', { tabId }),
  close: (tabId) => ipcRenderer.invoke('zvp:close', { tabId }),
  navigate: (tabId, url) => ipcRenderer.send('zvp:navigate', { tabId, url }),

  back: (tabId) => ipcRenderer.invoke('zvp:back', { tabId }),
  forward: (tabId) => ipcRenderer.invoke('zvp:forward', { tabId }),
  reload: (tabId) => ipcRenderer.invoke('zvp:reload', { tabId }),
  stop: (tabId) => ipcRenderer.invoke('zvp:stop', { tabId }),

  find: (text) => ipcRenderer.invoke('zvp:find', { text }),
  zoom: (delta) => ipcRenderer.invoke('zvp:zoom', { delta }),
  zoomReset: () => ipcRenderer.invoke('zvp:zoom-reset'),
  print: () => ipcRenderer.invoke('zvp:print'),
  useProxy: (url) => ipcRenderer.invoke('zvp:proxy', { url }),

  hide: () => ipcRenderer.invoke('zvp:hide'),
  show: () => ipcRenderer.invoke('zvp:show'),

  // the UI tells the main process where the chrome ends
  setChrome: (top, side) => ipcRenderer.send('zvp:chrome', { top, side }),
  onReady: (cb) => {
    const fn = () => cb();
    ipcRenderer.on('zvp:ready', fn);
    return () => ipcRenderer.removeListener('zvp:ready', fn);
  },
  onShortcut: (cb) => {
    const fn = (_e, p) => cb(p);
    ipcRenderer.on('zvp:shortcut', fn);
    return () => ipcRenderer.removeListener('zvp:shortcut', fn);
  },
  onState: (cb) => {
    const fn = (_e, s) => cb(s);
    ipcRenderer.on('zvp:state', fn);
    return () => ipcRenderer.removeListener('zvp:state', fn);
  },
  onOpenTab: (cb) => {
    const fn = (_e, url) => cb(url);
    ipcRenderer.on('zvp:open-tab', fn);
    return () => ipcRenderer.removeListener('zvp:open-tab', fn);
  },
  onDownload: (cb) => {
    const fn = (_e, d) => cb(d);
    ipcRenderer.on('zvp:download', fn);
    return () => ipcRenderer.removeListener('zvp:download', fn);
  }
});

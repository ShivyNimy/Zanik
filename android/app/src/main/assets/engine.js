/* =====================================================================
   ZANIK ANDROID ENGINE BRIDGE
   The Java shell owns one real WebView per tab (Android System WebView =
   Chromium), so Google, YouTube and every other site render natively —
   the same way a desktop browser renders them. There is no iframe.

   This file only translates the Zanik UI's engine API into calls on the
   Java object `ZanikShell`, and turns Java's reports back into the
   `__zvp(...)` state events the UI already understands.
   ===================================================================== */
(function () {
  const S = window.ZanikShell;
  if (!S || typeof S.open !== 'function') return;

  let stateCb = null, openTabCb = null, downloadCb = null;

  function pushState(s) {
    if (typeof window.__zvp === 'function') window.__zvp(s);
    else if (stateCb) stateCb(s);
  }

  window.ZanikEngine = {
    platform: 'android',
    version: 2,
    /** a real tab id from the shell, so UI and engine agree on one tab */
    newTabId: () => {
      try { return S.newTabIdForUi ? S.newTabIdForUi() : null; } catch { return null; }
    },
    open: (tabId, url) => S.open(tabId, url),
    activate: (tabId) => S.activate(tabId),
    close: (tabId) => S.close(tabId),
    back: (tabId) => S.back(tabId),
    forward: (tabId) => S.forward(tabId),
    reload: (tabId) => S.reload(tabId),
    stop: (tabId) => S.stop(tabId),
    show: () => S.show(),
    hide: () => S.hide(),
    find: (text) => S.find(text),
    zoom: (d) => S.zoom(d),
    zoomReset: () => S.zoomReset(),
    print: () => S.print(),
    useProxy: (url) => S.useProxy(url),
    setChrome: (top, side) => S.setChrome(top, side),
    onState: (cb) => { stateCb = cb; },
    onOpenTab: (cb) => { openTabCb = cb; },
    onDownload: (cb) => { downloadCb = cb; }
  };

  /* Java → UI */
  window.__zAndroidState = function (json) {
    let s = json;
    if (typeof json === 'string') { try { s = JSON.parse(json); } catch { return; } }
    pushState(s);
  };
  window.__zAndroidTab = function (json) {
    let s = json;
    if (typeof json === 'string') { try { s = JSON.parse(json); } catch { return; } }
    // pass {tabId, url, title} through so the UI adopts the engine's own tab
    if (openTabCb) openTabCb(s);
    else if (typeof window.__zvpNewTab === 'function') window.__zvpNewTab(s);
  };
  window.__zAndroidDownload = function (json) {
    let s = json;
    if (typeof json === 'string') { try { s = JSON.parse(json); } catch { return; } }
    if (downloadCb) downloadCb(s);
  };

  /* the app booted: report an empty engine so the UI can hide the surface */
  pushState({ tabId: null, url: '', title: '', ready: true });
})();

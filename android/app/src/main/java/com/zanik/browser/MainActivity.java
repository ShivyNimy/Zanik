package com.zanik.browser;

import android.annotation.SuppressLint;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Message;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import androidx.activity.OnBackPressedCallback;
import androidx.appcompat.app.AppCompatActivity;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * ZANIK ANDROID — a real multi-tab browser shell.
 *
 *  • The Zanik UI (android_asset/index.html) is the chrome: sidebar, tabs, theme.
 *  • Every tab is its own real WebView (Android System WebView = Chromium):
 *    YouTube, webmail, logins and video all work, because nothing is framed.
 *  • Tabs are fully independent — own history, own page, own scroll.
 *  • Java owns browsing; the UI only paints chrome and asks for actions.
 *  • State flows back through window.__zAndroidState({...}) → app.js.
 */
public class MainActivity extends AppCompatActivity {

    private static final int FILE_REQ = 1101;

    private WebView chrome;                        // the Zanik UI itself
    private FrameLayout stage;                     // where page WebViews live
    private final Map<String, TabWebView> tabs = new LinkedHashMap<>();
    private String activeId = null;
    private int chromeTopPx = 0, chromeSidePx = 0;
    private ValueCallback<Uri[]> filePathCallback;
    private boolean stageVisible = false;

    @SuppressLint({"SetJavaScriptEnabled", "ClickableViewAccessibility"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        Window w = getWindow();
        w.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
        w.setStatusBarColor(Color.parseColor("#0b0f1a"));
        w.setNavigationBarColor(Color.parseColor("#0b0f1a"));

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#0b0f1a"));

        // ---- Zanik chrome layer: painted first, full screen (the backdrop)
        chrome = new WebView(this);
        // a page sits ON TOP of this WebView, so the chrome must be opaque
        chrome.setBackgroundColor(Color.parseColor("#0b0f1a"));
        chrome.setLayerType(View.LAYER_TYPE_HARDWARE, null);
        WebView.setWebContentsDebuggingEnabled(false);
        chrome.setVerticalScrollBarEnabled(false);

        WebSettings cs = chrome.getSettings();
        cs.setJavaScriptEnabled(true);
        cs.setDomStorageEnabled(true);
        cs.setDatabaseEnabled(true);
        cs.setAllowFileAccess(true);
        cs.setAllowContentAccess(true);
        cs.setMediaPlaybackRequiresUserGesture(false);
        cs.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        cs.setUseWideViewPort(true);
        cs.setLoadWithOverviewMode(true);
        cs.setSupportZoom(false);
        CookieManager.getInstance().setAcceptThirdPartyCookies(chrome, true);

        chrome.addJavascriptInterface(new ShellBridge(), "ZanikShell");
        chrome.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, android.webkit.WebResourceRequest req) {
                // the chrome never leaves Zanik: every link becomes a real tab
                String u = req.getUrl().toString();
                if (u.startsWith("file:///android_asset/")) return false;
                final String id = newTabId();
                doOpen(id, u);
                deliverTabToUi(id, u);
                return true;
            }
        });
        chrome.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(() -> request.grant(request.getResources()));
            }

            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb,
                                             FileChooserParams params) {
                if (filePathCallback != null) filePathCallback.onReceiveValue(null);
                filePathCallback = cb;
                try {
                    Intent i = params.createIntent();
                    i.addCategory(Intent.CATEGORY_OPENABLE);
                    i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                    startActivityForResult(Intent.createChooser(i, "Choose file"), FILE_REQ);
                    return true;
                } catch (ActivityNotFoundException e) {
                    filePathCallback = null;
                    return false;
                }
            }
        });

        root.addView(chrome, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        // ---- page layer on top: it occupies only the content rectangle, so the
        // chrome keeps its own touches while the page gets scrolling, video and
        // every real site feature. Nothing is framed; this is the page surface.
        stage = new FrameLayout(this);
        stage.setBackgroundColor(Color.TRANSPARENT);
        stage.setVisibility(View.GONE);
        root.addView(stage, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        setContentView(root);
        chrome.loadUrl("file:///android_asset/index.html");

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                TabWebView t = active();
                if (stageVisible && t != null) {
                    if (t.canGoBack()) { t.goBack(); return; }
                    // last page: back to Zanik's own UI, like a browser's home
                    hideStage();
                    runJs("window.Zanik && window.Zanik.go && window.Zanik.go('home')");
                    return;
                }
                finish();
            }
        });
    }

    /* --------------------------------------------------------- JS bridge */
    public class ShellBridge {
        @android.webkit.JavascriptInterface
        public String platform() { return "android"; }

        /** the UI asks for a tab id *before* it navigates, so both sides agree */
        @android.webkit.JavascriptInterface
        public String newTabIdForUi() { return newTabId(); }

        @android.webkit.JavascriptInterface
        public void open(final String tabId, final String url) {
            final String id = (tabId == null || tabId.isEmpty()) ? newTabId() : tabId;
            runOnUiThread(() -> doOpen(id, url));
        }

        @android.webkit.JavascriptInterface
        public void activate(final String tabId) {
            runOnUiThread(() -> doActivate(tabId));
        }

        @android.webkit.JavascriptInterface
        public void close(final String tabId) {
            runOnUiThread(() -> doClose(tabId));
        }

        @android.webkit.JavascriptInterface
        public void back(final String tabId) {
            runOnUiThread(() -> { TabWebView t = tabs.get(tabId); if (t != null && t.canGoBack()) t.goBack(); });
        }

        @android.webkit.JavascriptInterface
        public void forward(final String tabId) {
            runOnUiThread(() -> { TabWebView t = tabs.get(tabId); if (t != null && t.canGoForward()) t.goForward(); });
        }

        @android.webkit.JavascriptInterface
        public void reload(final String tabId) {
            runOnUiThread(() -> {
                TabWebView t = tabs.get(tabId);
                if (t == null) return;
                if (t.getProgress() < 100) t.stopLoading();
                else t.reload();
            });
        }

        @android.webkit.JavascriptInterface
        public void stop(final String tabId) {
            runOnUiThread(() -> { TabWebView t = tabs.get(tabId); if (t != null) t.stopLoading(); });
        }

        @android.webkit.JavascriptInterface
        public void show() { runOnUiThread(() -> setStageVisible(true)); }

        @android.webkit.JavascriptInterface
        public void hide() { runOnUiThread(() -> setStageVisible(false)); }

        @android.webkit.JavascriptInterface
        public void setChrome(final float topDp, final float sideDp) {
            runOnUiThread(() -> {
                float d = getResources().getDisplayMetrics().density;
                chromeTopPx = Math.round(topDp * d);
                chromeSidePx = Math.round(sideDp * d);
                layoutStage();
            });
        }

        @android.webkit.JavascriptInterface
        public void find(final String text) {
            runOnUiThread(() -> {
                TabWebView t = active();
                if (t == null) return;
                if (text == null || text.isEmpty()) t.clearMatches();
                else t.findAllAsync(text);
            });
        }

        @android.webkit.JavascriptInterface
        public void zoom(final float dir) {
            runOnUiThread(() -> {
                TabWebView t = active();
                if (t == null) return;
                int next = Math.max(50, Math.min(250, t.textZoom() + (dir > 0 ? 10 : -10)));
                t.textZoom(next);
            });
        }

        @android.webkit.JavascriptInterface
        public void zoomReset() {
            runOnUiThread(() -> {
                TabWebView t = active();
                if (t != null) t.textZoom(100);
            });
        }

        @android.webkit.JavascriptInterface
        public void print() {
            runOnUiThread(() -> {
                TabWebView t = active();
                if (t != null && android.os.Build.VERSION.SDK_INT >= 21) {
                    android.print.PrintManager pm = (android.print.PrintManager)
                            getSystemService(android.content.Context.PRINT_SERVICE);
                    String job = "Zanik — " + t.getTitle();
                    pm.print(job, t.createPrintDocumentAdapter(job), null);
                }
            });
        }

        @android.webkit.JavascriptInterface
        public void useProxy(final String url) {
            if (url == null || url.isEmpty()) return;
            runOnUiThread(() -> doOpen(newTabId(), "https://r.jina.ai/" + url));
        }

        @android.webkit.JavascriptInterface
        public void openExternal(final String url) {
            runOnUiThread(() -> openExternally(Uri.parse(url)));
        }

    }

    /* ----------------------------------------------------- tab lifecycle */
    private String newTabId() {
        return "t" + System.currentTimeMillis() + Integer.toHexString((int) (Math.random() * 4096));
    }

    private void doOpen(String tabId, String url) {
        if (tabId == null) return;
        TabWebView t = tabs.get(tabId);
        if (t == null) {
            t = new TabWebView(this, tabId);
            tabs.put(tabId, t);
            FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
            lp.leftMargin = chromeSidePx;
            lp.topMargin = chromeTopPx;
            stage.addView(t, lp);
        }
        setStageVisible(true);
        doActivate(tabId);
        if (url == null || url.isEmpty() || url.equals("about:blank")) return;
        if (!url.equals(t.getUrl())) t.load(url);
    }

    private void doActivate(String tabId) {
        if (tabId == null || !tabs.containsKey(tabId)) return;
        activeId = tabId;
        for (Map.Entry<String, TabWebView> e : tabs.entrySet()) {
            e.getValue().setVisibility(e.getKey().equals(tabId) ? View.VISIBLE : View.GONE);
        }
        setStageVisible(true);
        layoutStage();
        TabWebView t = tabs.get(tabId);
        if (t != null) report(tabId, t, t.getProgress() < 100, null);
    }

    private void doClose(String tabId) {
        TabWebView t = tabs.remove(tabId);
        if (t != null) {
            stage.removeView(t);
            t.destroy();
        }
        if (tabId != null && tabId.equals(activeId)) {
            activeId = tabs.isEmpty() ? null : tabs.keySet().iterator().next();
            if (activeId != null) doActivate(activeId);
            else hideStage();
        }
    }

    private TabWebView active() {
        return activeId == null ? null : tabs.get(activeId);
    }

    private void setStageVisible(boolean visible) {
        stageVisible = visible && !tabs.isEmpty();
        stage.setVisibility(stageVisible ? View.VISIBLE : View.GONE);
        if (stageVisible) layoutStage();
    }

    private void hideStage() {
        setStageVisible(false);
        runJs("window.Zanik && window.Zanik.go && window.Zanik.go('home')");
    }

    /** the page surface starts where the chrome ends and never covers the
     *  sidebar, so every pixel of Zanik's own UI stays interactive. */
    private void layoutStage() {
        stage.post(() -> {
            for (TabWebView t : tabs.values()) {
                FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
                lp.leftMargin = chromeSidePx;
                lp.topMargin = chromeTopPx;
                t.setLayoutParams(lp);
            }
        });
    }

    /* ---------------------------------------------------- page → UI state */
    void report(String tabId, WebView v, boolean loading, String error) {
        if (v == null) return;
        try {
            JSONObject o = new JSONObject();
            o.put("tabId", tabId);
            o.put("url", v.getUrl() == null ? "" : v.getUrl());
            o.put("title", v.getTitle() == null ? "" : v.getTitle());
            o.put("loading", loading);
            o.put("canBack", v.canGoBack());
            o.put("canForward", v.canGoForward());
            o.put("secure", v.getUrl() != null && v.getUrl().startsWith("https://"));
            if (error != null) o.put("error", new JSONObject().put("desc", error));
            runJs("window.__zAndroidState && window.__zAndroidState(" + o + ")");
        } catch (Exception ignored) { }
    }

    void onTitle(String tabId, String title) {
        try {
            JSONObject o = new JSONObject();
            o.put("tabId", tabId);
            o.put("title", title == null ? "" : title);
            TabWebView t = tabs.get(tabId);
            if (t != null) {
                o.put("url", t.getUrl() == null ? "" : t.getUrl());
                o.put("canBack", t.canGoBack());
                o.put("canForward", t.canGoForward());
            }
            runJs("window.__zAndroidState && window.__zAndroidState(" + o + ")");
        } catch (Exception ignored) { }
    }

    void runJs(final String js) {
        chrome.post(() -> {
            try { chrome.evaluateJavascript(js, null); } catch (Exception ignored) { }
        });
    }

    void openExternally(Uri uri) {
        try { startActivity(new Intent(Intent.ACTION_VIEW, uri)); }
        catch (Exception e) { Toast.makeText(this, "No app can open this link", Toast.LENGTH_SHORT).show(); }
    }

    void downloadUrl(String url) {
        try {
            android.app.DownloadManager.Request r =
                    new android.app.DownloadManager.Request(Uri.parse(url));
            r.setNotificationVisibility(
                    android.app.DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            r.setDestinationInExternalPublicDir(android.os.Environment.DIRECTORY_DOWNLOADS,
                    android.webkit.URLUtil.guessFileName(url, null, null));
            ((android.app.DownloadManager) getSystemService(DOWNLOAD_SERVICE)).enqueue(r);
            Toast.makeText(this, "Downloading…", Toast.LENGTH_SHORT).show();
        } catch (Exception e) {
            openExternally(Uri.parse(url));
        }
    }

    /** target=_blank from a page → a real new Zanik tab */
    @SuppressWarnings("deprecation")
    void newTabFromMessage(Message resultMsg) {
        if (resultMsg == null) return;
        String id = newTabId();
        TabWebView created = new TabWebView(this, id);
        tabs.put(id, created);
        FrameLayout.LayoutParams clp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
        clp.leftMargin = chromeSidePx;
        clp.topMargin = chromeTopPx;
        stage.addView(created, clp);
        WebView.WebViewTransport transport = (WebView.WebViewTransport) resultMsg.obj;
        transport.setWebView(created);
        resultMsg.sendToTarget();
        doActivate(id);
        deliverTabToUi(id, "");
    }

    /** the UI adopts an engine-created tab (right id, right title, right order) */
    private void deliverTabToUi(final String tabId, final String url) {
        try {
            JSONObject o = new JSONObject();
            o.put("tabId", tabId);
            o.put("url", url == null ? "" : url);
            String host = "";
            try { host = Uri.parse(url).getHost(); } catch (Throwable ignored) { }
            o.put("title", (host == null || host.isEmpty()) ? "New tab" : host);
            runJs("window.__zAndroidTab && window.__zAndroidTab(" + o + ")");
        } catch (Exception ignored) { }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == FILE_REQ) {
            if (filePathCallback == null) return;
            Uri[] results = null;
            if (resultCode == RESULT_OK && data != null) {
                if (data.getData() != null) results = new Uri[]{data.getData()};
                else if (data.getClipData() != null) {
                    int n = data.getClipData().getItemCount();
                    results = new Uri[n];
                    for (int i = 0; i < n; i++) results[i] = data.getClipData().getItemAt(i).getUri();
                }
            }
            filePathCallback.onReceiveValue(results);
            filePathCallback = null;
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    @Override
    protected void onDestroy() {
        for (TabWebView t : new ArrayList<>(tabs.values())) t.destroy();
        tabs.clear();
        if (stage != null) stage.removeAllViews();
        if (chrome != null) { chrome.removeJavascriptInterface("ZanikShell"); chrome.destroy(); }
        super.onDestroy();
    }
}

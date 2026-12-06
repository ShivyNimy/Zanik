package com.zanik.browser;

import android.annotation.SuppressLint;
import android.graphics.Color;
import android.os.Message;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.DownloadListener;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.webkit.WebSettingsCompat;
import androidx.webkit.WebViewFeature;

/**
 * ONE independent browser tab: its own WebView, its own history, its own
 * renderer. Nothing here is framed — this *is* the page surface.
 */
@SuppressLint("ViewConstructor")
public class TabWebView extends WebView {

    public final String tabId;
    private final MainActivity host;

    @SuppressLint({"SetJavaScriptEnabled", "ClickableViewAccessibility"})
    public TabWebView(MainActivity activity, String tabId) {
        super(activity);
        this.host = activity;
        this.tabId = tabId;

        setBackgroundColor(Color.parseColor("#ffffff"));
        setLayoutParams(new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        WebSettings s = getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setSupportZoom(true);
        s.setBuiltInZoomControls(true);
        s.setDisplayZoomControls(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setJavaScriptCanOpenWindowsAutomatically(true);
        s.setSupportMultipleWindows(true);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
        s.setUserAgentString(s.getUserAgentString().replace("; wv", ""));
        s.setTextZoom(100);
        // follow the theme so pages never flash white in dark mode
        try {
            if (WebViewFeature.isFeatureSupported(WebViewFeature.ALGORITHMIC_DARKENING)) {
                WebSettingsCompat.setAlgorithmicDarkeningAllowed(s, true);
            }
        } catch (Throwable ignored) { }
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(this, true);

        setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                String scheme = req.getUrl().getScheme();
                if (scheme != null && !(scheme.equals("http") || scheme.equals("https")
                        || scheme.equals("file") || scheme.equals("about"))) {
                    host.openExternally(req.getUrl());
                    return true;
                }
                return false;
            }

            @Override
            public void onPageStarted(WebView v, String url, android.graphics.Bitmap icon) {
                host.report(tabId, v, true, null);
            }

            @Override
            public void onPageFinished(WebView v, String url) {
                host.report(tabId, v, false, null);
            }

            @Override
            public void onReceivedError(WebView v, WebResourceRequest req,
                                        android.webkit.WebResourceError err) {
                if (req != null && req.isForMainFrame()) {
                    host.report(tabId, v, false, String.valueOf(err.getDescription()));
                }
            }

            @Override
            public void onReceivedHttpError(WebView v, WebResourceRequest req,
                                           android.webkit.WebResourceResponse res) {
                if (req != null && req.isForMainFrame() && res != null
                        && res.getStatusCode() >= 500) {
                    host.report(tabId, v, false, "Server error " + res.getStatusCode());
                }
            }
        });

        setWebChromeClient(new WebChromeClient() {
            @Override
            public void onReceivedTitle(WebView v, String title) {
                host.onTitle(tabId, title);
            }

            @Override
            public void onProgressChanged(WebView v, int progress) {
                host.report(tabId, v, progress < 100, null);
            }

            @Override
            public boolean onCreateWindow(WebView view, boolean isDialog,
                                          boolean isUserGesture, Message resultMsg) {
                // target=_blank / window.open → a real new Zanik tab
                host.newTabFromMessage(resultMsg);
                return true;
            }

            @Override
            public void onPermissionRequest(final android.webkit.PermissionRequest request) {
                host.runOnUiThread(() -> {
                    try { request.grant(request.getResources()); } catch (Throwable ignored) { }
                });
            }
        });

        setDownloadListener(new DownloadListener() {
            @Override
            public void onDownloadStart(String url, String ua, String disposition,
                                        String mime, long size) {
                host.downloadUrl(url);
            }
        });
    }

    /** page text zoom, as a percentage (100 = default) */
    public int textZoom() { return getSettings().getTextZoom(); }
    public void textZoom(int percent) { getSettings().setTextZoom(percent); }

    public void load(String url) {
        if (url == null || url.isEmpty()) url = "https://duckduckgo.com/";
        loadUrl(url);
    }
}

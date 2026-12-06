package com.zanik.browser;

import android.app.Application;
import android.webkit.WebView;

public class App extends Application {
    @Override
    public void onCreate() {
        super.onCreate();
        // Debug-friendly WebView + enable file access for local assets
        WebView.setWebContentsDebuggingEnabled(false);
    }
}

package com.youhuyan.cloudnotes;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.KeyEvent;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebSettings;
import android.util.Patterns;

import java.util.regex.Matcher;

public class MainActivity extends Activity {
    private WebView webView;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        webView = new WebView(this);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setSupportMultipleWindows(false);
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String scheme = request.getUrl().getScheme();
                return !("https".equalsIgnoreCase(scheme) || "http".equalsIgnoreCase(scheme));
            }
        });
        webView.setWebChromeClient(new WebChromeClient());
        setContentView(webView);

        String appUrl = BuildConfig.CLOUD_NOTES_URL;
        if (appUrl == null || appUrl.trim().isEmpty()) {
            android.widget.Toast.makeText(this, "智能笔记网页地址尚未配置", android.widget.Toast.LENGTH_LONG).show();
            finish();
            return;
        }
        boolean restored = savedInstanceState != null && webView.restoreState(savedInstanceState) != null;
        String sharedUrl = getSharedUrl(getIntent());
        if (!restored || sharedUrl != null) webView.loadUrl(buildPageUrl(appUrl, sharedUrl));
    }

    private String getSharedUrl(Intent intent) {
        if (intent == null || !Intent.ACTION_SEND.equals(intent.getAction())) return null;
        String text = intent.getStringExtra(Intent.EXTRA_TEXT);
        if (text == null || text.trim().isEmpty()) text = intent.getStringExtra(Intent.EXTRA_HTML_TEXT);
        if (text == null) return null;
        Matcher matcher = Patterns.WEB_URL.matcher(text);
        if (!matcher.find()) return null;
        String value = matcher.group().replaceAll("[.,;!?\\)\\]}>]+$", "");
        if (!value.matches("(?i)^https?://.*")) value = "https://" + value;
        try {
            Uri uri = Uri.parse(value);
            if (!"http".equalsIgnoreCase(uri.getScheme()) && !"https".equalsIgnoreCase(uri.getScheme())) return null;
            return uri.toString();
        } catch (Exception ignored) {
            return null;
        }
    }

    private String buildPageUrl(String base, String sharedUrl) {
        Uri.Builder builder = Uri.parse(base).buildUpon();
        if (sharedUrl != null) builder.appendQueryParameter("capture", sharedUrl);
        return builder.build().toString();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        String sharedUrl = getSharedUrl(intent);
        if (sharedUrl != null && webView != null) {
            webView.loadUrl(buildPageUrl(BuildConfig.CLOUD_NOTES_URL, sharedUrl));
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        if (webView != null) webView.saveState(outState);
        super.onSaveInstanceState(outState);
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_BACK && webView != null && webView.canGoBack()) {
            webView.goBack();
            return true;
        }
        return super.onKeyDown(keyCode, event);
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.stopLoading();
            webView.loadUrl("about:blank");
            webView.setWebChromeClient(null);
            webView.setWebViewClient(null);
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}

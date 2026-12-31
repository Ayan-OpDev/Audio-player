package com.aetheraudio.app;

import android.os.Bundle;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;

public class MainActivity extends BridgeActivity {
    private boolean audioClientAttached = false;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(LocalFolderPlugin.class);
        super.onCreate(savedInstanceState);
    }

    @Override
    public void onStart() {
        super.onStart();
        if (!audioClientAttached && getBridge() != null && getBridge().getWebView() != null) {
            audioClientAttached = true;
            getBridge().setWebViewClient(new BridgeWebViewClient(getBridge()) {
                @Override
                public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                    WebResourceResponse audioRes = LocalFolderPlugin.interceptAudioRequest(MainActivity.this, request);
                    if (audioRes != null) {
                        return audioRes;
                    }
                    return super.shouldInterceptRequest(view, request);
                }
            });
        }
    }
}

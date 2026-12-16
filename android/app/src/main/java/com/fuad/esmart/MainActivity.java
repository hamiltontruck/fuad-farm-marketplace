package com.fuad.esmart;

import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;
import java.nio.charset.StandardCharsets;

/** SystemBars alone owns keyboard and system-bar insets. */
public class MainActivity extends BridgeActivity {
    public WebView appWebView() { return bridge.getWebView(); }
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        bridge.setWebViewClient(new BridgeWebViewClient(bridge) {
            @Override public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view,url);
                if (!"fuad-farm-marketplace.adilabdu52.chatgpt.site".equals(android.net.Uri.parse(url).getHost())) return;
                try (var input=getAssets().open("public/native-layout.js")) {
                    var output=new java.io.ByteArrayOutputStream();
                    byte[] buffer=new byte[4096];int count;
                    while((count=input.read(buffer))!=-1)output.write(buffer,0,count);
                    view.evaluateJavascript(new String(output.toByteArray(),StandardCharsets.UTF_8),null);
                } catch (java.io.IOException error) { android.util.Log.e("FuadLayout","Native layout asset unavailable",error); }
            }
        });
        getOnBackPressedDispatcher().addCallback(this,new OnBackPressedCallback(true) {
            @Override public void handleOnBackPressed() {
                bridge.getWebView().evaluateJavascript("Boolean(window.__fuadNativeBack && window.__fuadNativeBack())",handled->{
                    if ("true".equals(handled)) return;
                    if (bridge.getWebView().canGoBack()) bridge.getWebView().goBack();
                    else moveTaskToBack(true);
                });
            }
        });
    }
}

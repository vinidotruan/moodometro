package com.moodometro.app;

import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

public class MainActivity extends BridgeActivity {

    // Se a página nunca avisar que pintou, a abertura nativa sai sozinha depois deste tempo.
    private static final long SPLASH_MAX_MS = 3000;

    private boolean webPainted = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Tem que vir antes do super.onCreate.
        SplashScreen splash = SplashScreen.installSplashScreen(this);
        registerPlugin(TouchHapticsPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        // Sem WebView no aparelho não tem página pra esperar.
        if (bridge == null) return;

        WebView webView = bridge.getWebView();
        // O WebView nasce branco: com a cor da abertura não pisca antes da página pintar.
        webView.setBackgroundColor(getColor(R.color.splash_bg));

        // Segura a abertura nativa até a página ter o que mostrar. A abertura web (src/index.html)
        // começa com o mesmo rosto, no mesmo lugar, e continua dali.
        splash.setKeepOnScreenCondition(() -> !webPainted);
        bridge.addWebViewListener(
            new WebViewListener() {
                @Override
                public void onPageCommitVisible(WebView view, String url) {
                    releaseSplash(view);
                }
            }
        );
        new Handler(Looper.getMainLooper()).postDelayed(() -> releaseSplash(webView), SPLASH_MAX_MS);
    }

    private void releaseSplash(WebView view) {
        webPainted = true;
        // A condição só é conferida num novo desenho da tela.
        view.postInvalidate();
    }
}

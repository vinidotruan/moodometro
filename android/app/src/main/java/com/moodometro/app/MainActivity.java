package com.moodometro.app;

import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebView;
import android.widget.ImageView;
import androidx.activity.EdgeToEdge;
import androidx.core.splashscreen.SplashScreen;
import androidx.core.splashscreen.SplashScreenViewProvider;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

public class MainActivity extends BridgeActivity {

    // Se a página nunca avisar que pintou, o rosto nativo sai sozinho depois deste tempo.
    private static final long SPLASH_MAX_MS = 3000;
    /** Tempo que a página tem pra chegar na tela antes de o rosto nativo sair da frente. */
    private static final long HANDOVER_MS = 80;

    /** A animação da abertura web (src/index.html) recomeça na hora em que aparece. Falso: o rosto ainda não existe. */
    private static final String RESTART =
        "(() => { const s = document.getElementById('mm-splash');" +
        " if (!s) return !!document.querySelector('app-root > *');" +
        " if (!s.querySelector('svg')) return false;" +
        " s.dataset.t = performance.now();" +
        " s.getAnimations({ subtree: true }).forEach((a) => { a.currentTime = 0; });" +
        " return true; })()";

    /** O rosto da abertura, na frente da página até ela desenhar o dela; sem isto pisca. */
    private ImageView face;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Tem que vir antes do super.onCreate.
        SplashScreen splash = SplashScreen.installSplashScreen(this);
        registerPlugin(TouchHapticsPlugin.class);
        registerPlugin(DeviceKeysPlugin.class);
        registerPlugin(MoodWidgetPlugin.class);
        registerPlugin(SpotifyAppPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        // Sem WebView no aparelho não tem página pra esperar.
        if (bridge == null) return;

        WebView webView = bridge.getWebView();
        // O WebView nasce branco: com a cor da abertura não pisca antes da página pintar.
        webView.setBackgroundColor(getColor(R.color.splash_bg));

        // A abertura do sistema sai de uma vez: a saída de fábrica apaga o rosto antes de mostrar o que
        // está atrás. Atrás dela já está o mesmo rosto, no mesmo lugar.
        face = new ImageView(this);
        face.setImageResource(R.drawable.splash_icon);
        face.setScaleType(ImageView.ScaleType.CENTER);
        face.setBackgroundColor(getColor(R.color.splash_bg));
        face.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        ((ViewGroup) getWindow().getDecorView()).addView(face);
        splash.setOnExitAnimationListener(SplashScreenViewProvider::remove);

        bridge.addWebViewListener(
            new WebViewListener() {
                @Override
                public void onPageCommitVisible(WebView view, String url) {
                    waitPage(view);
                }
            }
        );
        new Handler(Looper.getMainLooper()).postDelayed(() -> removeFace(webView), SPLASH_MAX_MS);
    }

    /** A página avisa que começou a aparecer antes de ter o rosto: confere até ele existir, e espera ele ser desenhado. */
    private void waitPage(WebView view) {
        if (face == null) return;
        view.evaluateJavascript(RESTART, (ready) -> {
            if (!"true".equals(ready)) {
                view.postDelayed(() -> waitPage(view), 16);
                return;
            }
            view.postVisualStateCallback(
                0,
                new WebView.VisualStateCallback() {
                    @Override
                    public void onComplete(long id) {
                        removeFace(view);
                    }
                }
            );
        });
    }

    /** Em alguns aparelhos a página começa embaixo da barra do sistema: o rosto desliza até o centro dela. */
    private void removeFace(WebView web) {
        if (face == null) return;
        ImageView view = face;
        face = null;
        int[] from = new int[2], to = new int[2];
        view.getLocationOnScreen(from);
        web.getLocationOnScreen(to);
        view
            .animate()
            .translationX(to[0] + web.getWidth() / 2f - from[0] - view.getWidth() / 2f)
            .translationY(to[1] + web.getHeight() / 2f - from[1] - view.getHeight() / 2f)
            .setDuration(HANDOVER_MS)
            .withEndAction(() -> ((ViewGroup) view.getParent()).removeView(view));
    }
}

package com.moodometro.app;

import android.os.Build;
import android.view.HapticFeedbackConstants;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Toque leve do próprio Android. O @capacitor/haptics liga o motor direto, com força padrão e por
 * mais tempo; este aqui usa o efeito do sistema e respeita o ajuste de vibração do aparelho.
 */
@CapacitorPlugin(name = "TouchHaptics")
public class TouchHapticsPlugin extends Plugin {

    /** Uma escolha mudou (aba, humor, chip, tema). */
    @PluginMethod
    public void select(PluginCall call) {
        perform(call, Build.VERSION.SDK_INT >= 34 ? HapticFeedbackConstants.SEGMENT_TICK : HapticFeedbackConstants.CLOCK_TICK);
    }

    /** Um passo da barrinha: acontece muitas vezes seguidas, então é o mais fraco. */
    @PluginMethod
    public void tick(PluginCall call) {
        perform(call, Build.VERSION.SDK_INT >= 34 ? HapticFeedbackConstants.SEGMENT_FREQUENT_TICK : HapticFeedbackConstants.CLOCK_TICK);
    }

    private void perform(PluginCall call, int effect) {
        bridge.executeOnMainThread(() -> {
            bridge.getWebView().performHapticFeedback(effect);
            call.resolve();
        });
    }
}

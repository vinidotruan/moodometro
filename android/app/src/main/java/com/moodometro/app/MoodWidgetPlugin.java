package com.moodometro.app;

import android.Manifest;
import android.app.NotificationManager;
import android.app.WallpaperManager;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.os.Build;
import android.util.DisplayMetrics;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.IOException;
import org.json.JSONObject;

/** O app entrega o retrato pronto (src/app/core/widget.service.ts); aqui só guarda e redesenha os widgets. */
@CapacitorPlugin(
    name = "MoodWidget",
    permissions = @Permission(alias = MoodWidgetPlugin.CARD, strings = { Manifest.permission.POST_NOTIFICATIONS })
)
public class MoodWidgetPlugin extends Plugin {

    static final String CARD = "aviso";

    @PluginMethod
    public void save(PluginCall call) {
        String json = call.getString("json");
        if (json == null) {
            call.reject("Sem conteúdo");
            return;
        }
        try {
            WidgetStore.save(getContext(), json);
            MoodWidget.updateAll(getContext());
            LockScreen.update(getContext());
            WidgetNews.plan(getContext());
            call.resolve();
        } catch (IOException e) {
            call.reject("Não deu pra guardar");
        }
    }

    /** O que dá pra mostrar na tela de bloqueio. Com `ask`, pede a permissão de avisos (Android 13 em diante). */
    @PluginMethod
    public void lockScreen(PluginCall call) {
        boolean ask = Boolean.TRUE.equals(call.getBoolean("ask", false));
        if (ask && Build.VERSION.SDK_INT >= 33 && getPermissionState(CARD) != PermissionState.GRANTED) {
            requestPermissionForAlias(CARD, call, "answer");
            return;
        }
        answer(call);
    }

    @PermissionCallback
    private void answer(PluginCall call) {
        boolean allowed = getContext().getSystemService(NotificationManager.class).areNotificationsEnabled();
        call.resolve(new JSObject().put("allowed", allowed).put("widget", LockScreen.hasWidgets()));
    }

    /**
     * O último desenho vira o papel de parede da tela de bloqueio. O Android não deixa um app ler o papel
     * de parede atual (do 13 em diante), então não há como guardar o antigo: a tela avisa antes.
     */
    @PluginMethod
    public void wallpaper(PluginCall call) {
        Context context = getContext();
        JSONObject drawing = WidgetStore.read(context).optJSONObject("desenho");
        WallpaperManager manager = WallpaperManager.getInstance(context);
        if (drawing == null || !manager.isWallpaperSupported() || !manager.isSetWallpaperAllowed()) {
            call.reject("Sem desenho ou sem papel de parede");
            return;
        }
        try {
            DisplayMetrics screen = new DisplayMetrics();
            getActivity().getWindowManager().getDefaultDisplay().getRealMetrics(screen);
            int wide = Math.min(screen.widthPixels, screen.heightPixels), tall = Math.max(screen.widthPixels, screen.heightPixels);
            Bitmap paper = Bitmap.createBitmap(wide, tall, Bitmap.Config.ARGB_8888);
            Canvas canvas = new Canvas(paper);
            canvas.drawColor(WidgetDesenho.PAPER_COLOR);
            int side = Math.round(wide * 0.86f);
            // Um pouco abaixo do meio: o relógio fica em cima.
            canvas.drawBitmap(WidgetDesenho.paint(drawing.optJSONArray("tracos"), side, false), (wide - side) / 2f, tall * 0.55f - side / 2f, null);
            // Só a tela de bloqueio, e fora do backup do Android.
            manager.setBitmap(paper, null, false, WallpaperManager.FLAG_LOCK);
            call.resolve();
        } catch (IOException | RuntimeException e) {
            call.reject("Não deu pra trocar");
        }
    }
}

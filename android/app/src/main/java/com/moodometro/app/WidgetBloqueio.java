package com.moodometro.app;

import android.content.Context;
import android.util.SizeF;
import android.widget.RemoteViews;
import org.json.JSONObject;

/** Tela de bloqueio (Android 16 em diante): o humor e, se a pessoa deixou, o recado ou o desenho mais novo. */
public class WidgetBloqueio extends WidgetRecado {

    @Override
    RemoteViews draw(Context context, JSONObject data, Look look, SizeF size, boolean stale) {
        JSONObject safe = LockScreen.allowed(data);
        // Qualquer um lê a tela de bloqueio: nada de nome, só se é amizade.
        who = "amizade".equals(text(data, "tipo")) ? context.getString(R.string.widget_amizade) : "";
        MoodWidget model = null;
        if (!stale && safe.has("desenho")) model = new WidgetDesenho();
        else if (stale || !safe.has("recado")) model = new WidgetHumor();
        if (model == null) return super.draw(context, safe, look, size, stale);
        model.fit(context, size);
        model.news = news;
        model.who = who;
        return model.draw(context, safe, look, size, stale);
    }
}

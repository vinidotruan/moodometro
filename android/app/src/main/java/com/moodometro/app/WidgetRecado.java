package com.moodometro.app;

import android.content.Context;
import android.util.SizeF;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONObject;

/** Médio: o humor do par e o último recado do mural. */
public class WidgetRecado extends MoodWidget {

    @Override
    float width() {
        return 310;
    }

    @Override
    float sideEnd() {
        return 8;
    }

    @Override
    float sideWidth(SizeF size) {
        return size.getWidth() * 0.37f - margin - sideEnd();
    }

    @Override
    float titleSize(String title) {
        return 16;
    }

    @Override
    RemoteViews draw(Context context, JSONObject data, Look look, SizeF size, boolean stale) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_recado);
        back(views, look.back);
        views.setViewVisibility(R.id.widget_lado_fundo, View.VISIBLE);
        views.setInt(R.id.widget_lado_fundo, "setColorFilter", mood(context, views, data, look, size, look.side, stale));

        JSONObject note = data.optJSONObject("recado");
        if (data.optBoolean("recadoEscondido")) {
            note(context, views, look, size, R.string.widget_mural, context.getString(R.string.widget_recado_guardado), false, "");
        } else if (note == null) {
            note(context, views, look, size, R.string.widget_mural, context.getString(R.string.widget_sem_recado), false, "");
        } else if (stale) {
            note(context, views, look, size, R.string.widget_mural, context.getString(R.string.widget_recado_antigo), false, "");
        } else {
            int top = note.optBoolean("meu") ? R.string.widget_mural_meu : R.string.widget_mural;
            note(context, views, look, size, top, body(context, note), true, hour(text(note, "em")));
        }
        return views;
    }

    static String body(Context context, JSONObject note) {
        if (note.optBoolean("desenho")) return context.getString(R.string.widget_recado_desenho);
        String body = (text(note, "texto") + " " + text(note, "emoji")).trim();
        // Foto não entra no widget: só avisa que tem uma.
        if (!note.optBoolean("foto")) return body;
        return body.isEmpty() ? context.getString(R.string.widget_foto) : "📷 " + body;
    }

    /** O convite usa o lado do recado pra explicar o que falta. */
    @Override
    RemoteViews invite(Context context, Look look, SizeF size, int title, int about, String sign) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_recado);
        back(views, look.side);
        views.setViewVisibility(R.id.widget_lado_fundo, View.GONE);
        side(views, look, size, context.getString(R.string.widget_app), sign, "", "", "");
        ring(views, look.line, true);
        note(context, views, look, size, title, context.getString(about), false, context.getString(R.string.widget_toque));
        views.setTextColor(R.id.widget_mural, look.text);
        grow(views, zoom(size), R.id.widget_mural, 16);
        return views;
    }

    private void note(Context context, RemoteViews views, Look look, SizeF size, int top, String body, boolean strong, String below) {
        float zoom = zoom(size);
        put(views, R.id.widget_mural, context.getString(top), look.soft);
        put(views, R.id.widget_recado, body, strong ? look.text : look.soft);
        below(views, R.id.widget_recado_hora, below, look.soft, 13 * zoom, size.getWidth() * 0.63f - 16 - margin);
        float letter = strong ? 16 : 14;
        float above = low ? 2 : 6, under = low ? 3 : 6;
        pad(views, R.id.widget_nota, 16, margin, margin, margin);
        pad(views, R.id.widget_recado, 0, above * zoom, 0, under * zoom);
        // Sem o limite, a última linha aparece cortada ao meio.
        float free = (size.getHeight() - 2 * margin) / zoom - above - under - font * 15.5f * (below.isEmpty() ? 1 : 2);
        int lines = (int) (free / (font * letter * 1.2f));
        if (lines < 1) views.setViewVisibility(R.id.widget_mural, View.GONE);
        views.setInt(R.id.widget_recado, "setMaxLines", Math.max(1, Math.min(5, lines)));
        grow(views, zoom, R.id.widget_mural, 13);
        grow(views, zoom, R.id.widget_recado, letter);
    }
}

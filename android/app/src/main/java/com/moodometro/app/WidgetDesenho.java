package com.moodometro.app;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.util.SizeF;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;

/** Quadrado: o último desenho que o par mandou. Vem em traços, e vira imagem só aqui, na hora de mostrar. */
public class WidgetDesenho extends MoodWidget {

    static final int SIDE = 600;
    /** Lado do papel nas contas do app (WidgetDrawing, em widget-snapshot.ts). */
    private static final float PAPER = 1000f;

    /** O papel do desenho é sempre este, em qualquer tema: quem manda e quem recebe veem a mesma coisa. */
    static final int PAPER_COLOR = 0xFFFFFDF8;
    private static final int INK = 0xFF3D3A4E;

    /** Sem desenho pra mostrar, o toque já abre o papel em branco. */
    @Override
    String target(JSONObject data) {
        return data.optString("estado").equals("ok") && data.isNull("desenho") ? "desenho" : super.target(data);
    }

    @Override
    RemoteViews draw(Context context, JSONObject data, Look look, SizeF size, boolean stale) {
        JSONObject drawing = data.optJSONObject("desenho");
        if (drawing == null || stale) {
            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_humor);
            back(views, look.back);
            side(
                views,
                look,
                size,
                top(context, R.string.widget_desenhos),
                "✎",
                context.getString(R.string.widget_sem_desenho),
                "",
                context.getString(drawing == null ? R.string.widget_sem_desenho_sobre : R.string.widget_toque)
            );
            ring(views, look.line, true);
            return views;
        }
        String at = text(drawing, "em");
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_desenho);
        back(views, PAPER_COLOR);
        views.setImageViewBitmap(R.id.widget_desenho, paint(drawing.optJSONArray("tracos"), SIDE, false));
        views.setInt(R.id.widget_desenho, "setImageAlpha", today(at) ? 255 : 115);
        below(views, R.id.widget_desenho_hora, news.isEmpty() ? hour(at) : news, INK, 13 * zoom(size), size.getWidth() - 2 * margin);
        // No tamanho menor a hora taparia o desenho: ele começa embaixo dela.
        boolean small = Math.min(size.getWidth(), size.getHeight()) < 130;
        pad(views, R.id.widget_desenho, 8, small ? margin + 2 + 18 * font : 8, 8, 8);
        // A etiqueta tem 10 de folga do lado e 4 em cima: descontada, a letra cai na margem.
        pad(views, R.id.widget_desenho_lugar, margin - 10, margin - 6, margin - 10, 0);
        return views;
    }

    /** Com `paper`, a imagem sai inteira, com o papel embaixo. */
    static Bitmap paint(JSONArray strokes, int side, boolean paper) {
        Bitmap bitmap = Bitmap.createBitmap(side, side, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bitmap);
        if (paper) canvas.drawColor(PAPER_COLOR);
        canvas.scale(side / PAPER, side / PAPER);
        Paint pen = new Paint(Paint.ANTI_ALIAS_FLAG);
        pen.setStyle(Paint.Style.STROKE);
        pen.setStrokeCap(Paint.Cap.ROUND);
        pen.setStrokeJoin(Paint.Join.ROUND);
        for (int i = 0; strokes != null && i < strokes.length(); i++) {
            JSONObject stroke = strokes.optJSONObject(i);
            JSONArray p = stroke == null ? null : stroke.optJSONArray("p");
            if (p == null || p.length() < 2) continue;
            try {
                pen.setColor(Color.parseColor(stroke.optString("c")));
            } catch (IllegalArgumentException e) {
                pen.setColor(INK);
            }
            pen.setStrokeWidth((float) stroke.optDouble("e", 12));
            canvas.drawPath(curve(p), pen);
        }
        return bitmap;
    }

    /** Passa pelo meio de cada par de pontos: a linha sai redonda, como na tela de desenhar. */
    private static Path curve(JSONArray p) {
        Path path = new Path();
        float x = (float) p.optDouble(0), y = (float) p.optDouble(1);
        path.moveTo(x, y);
        for (int i = 2; i + 1 < p.length(); i += 2) {
            float nx = (float) p.optDouble(i), ny = (float) p.optDouble(i + 1);
            path.quadTo(x, y, (x + nx) / 2, (y + ny) / 2);
            x = nx;
            y = ny;
        }
        // Um ponto só também aparece: a ponta redonda desenha a bolinha.
        path.lineTo(x, y + 0.01f);
        return path;
    }
}

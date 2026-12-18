package com.moodometro.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.res.Resources;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.DashPathEffect;
import android.graphics.Paint;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.ArrayMap;
import android.util.SizeF;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.widget.RemoteViews;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.json.JSONObject;

/**
 * Widgets da tela inicial. Todos leem o mesmo retrato (WidgetStore) e mostram o que o app viu por último,
 * sempre com a hora. Da internet vem só o "Tem novidade" (WidgetNews). O sistema chama de novo a cada
 * 30 min só pra virar o dia ("hoje" deixa de ser hoje).
 */
public abstract class MoodWidget extends AppWidgetProvider {

    /** Depois disto o recado e o desenho saem da tela: a pessoa pode já ter apagado, e só o app sabe. */
    private static final long STALE = 7 * 24 * 60 * 60 * 1000L;

    /** Emoji de hoje, e o anel em volta quando não é de hoje, em dp. Menor que LEAST, sai uma linha de texto. */
    private static final float EMOJI = 40, RING = 44, LEAST = 28;
    /** O quanto a caixa do emoji pode ir pra esquerda da letra. */
    private static final float INSET = 8;

    static final Class<?>[] ALL = { WidgetHumor.class, WidgetRecado.class, WidgetDesenho.class, WidgetBloqueio.class };

    /** "Tem novidade", ou vazio. Fica no lugar de uma linha pequena: o que já estava na tela continua. */
    String news = "";

    /** Primeiro nome de quem a pessoa escolheu pra este widget, no lugar de "Seu par". Vazio: o de sempre. */
    String who = "";

    /** Tamanho de letra que a pessoa escolheu nos ajustes do Android. */
    float font = 1;

    /** Da letra até a borda, em dp: 16 no reto, e 14 até a curva quando o canto é grande. */
    float margin = 16;

    /** Widget baixo: os respiros encolhem. */
    boolean low;

    private float density = 1;

    /** Largura do modelo na folha de desenho; a altura é a mesma em todos. */
    float width() {
        return 150;
    }

    /** Folga à direita do lado do humor. */
    float sideEnd() {
        return 12;
    }

    /** Largura de texto do lado do humor, sem a margem. */
    float sideWidth(SizeF size) {
        return size.getWidth() - margin - sideEnd();
    }

    /** Pra onde vai o toque. */
    String target(JSONObject data) {
        return "janela";
    }

    /** Cada modelo preenche o seu desenho; `data` já é de um namoro confirmado. */
    abstract RemoteViews draw(Context context, JSONObject data, Look look, SizeF size, boolean stale);

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        redraw(context, manager, ids);
        // Widget novo na tela, ou celular que acabou de ligar.
        WidgetNews.plan(context);
    }

    @Override
    public void onDeleted(Context context, int[] ids) {
        WidgetStore.forget(context, ids);
    }

    @Override
    public void onDisabled(Context context) {
        WidgetNews.plan(context);
    }

    private void redraw(Context context, AppWidgetManager manager, int[] ids) {
        for (int id : ids) manager.updateAppWidget(id, fitted(context, manager.getAppWidgetOptions(id), id));
    }

    /** A pessoa esticou ou encolheu o widget. */
    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        redraw(context, manager, new int[] { id });
    }

    static void updateAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        for (MoodWidget widget : new MoodWidget[] { new WidgetHumor(), new WidgetRecado(), new WidgetDesenho(), new WidgetBloqueio() }) {
            widget.redraw(context, manager, manager.getAppWidgetIds(new ComponentName(context, widget.getClass())));
        }
    }

    /** Uma versão por tamanho (em pé e deitado); antes do Android 12 só dá uma, então vale o menor. */
    private RemoteViews fitted(Context context, Bundle options, int id) {
        if (Build.VERSION.SDK_INT >= 31) {
            List<SizeF> sizes = options.getParcelableArrayList(AppWidgetManager.OPTION_APPWIDGET_SIZES);
            if (sizes != null && !sizes.isEmpty()) {
                Map<SizeF, RemoteViews> views = new ArrayMap<>();
                for (SizeF size : sizes.subList(0, Math.min(sizes.size(), 4))) views.put(size, build(context, size, id));
                return new RemoteViews(views);
            }
        }
        return build(
            context,
            new SizeF(
                options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH),
                options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT)
            ),
            id
        );
    }

    RemoteViews build(Context context, SizeF size) {
        return build(context, size, AppWidgetManager.INVALID_APPWIDGET_ID);
    }

    RemoteViews build(Context context, SizeF size, int id) {
        return build(context, size, id, WidgetStore.choice(context, id));
    }

    RemoteViews build(Context context, SizeF size, int id, String chave) {
        fit(context, size);
        JSONObject data = WidgetStore.read(context, chave);
        news = data.optBoolean("novidade") ? context.getString(R.string.widget_novidade) : "";
        who = text(data, "nome");
        Look look = new Look(context, data.optJSONObject("cores"));
        RemoteViews views;
        switch (data.optString("estado")) {
            case "ok":
                views = draw(context, data, look, size, stale(data));
                break;
            case "sem_par":
                views = invite(context, look, size, R.string.widget_sem_par, R.string.widget_sem_par_sobre, "+");
                break;
            case "escolher":
                views = invite(context, look, size, R.string.widget_escolher, R.string.widget_escolher_sobre, "?");
                // A conexão acabou: o toque já abre a escolha de outra pessoa.
                if (id != AppWidgetManager.INVALID_APPWIDGET_ID) {
                    views.setOnClickPendingIntent(android.R.id.background, WidgetEscolha.open(context, id));
                    return views;
                }
                break;
            case "":
            case "sem_login":
                views = invite(context, look, size, R.string.widget_sem_login, R.string.widget_sem_login_sobre, "+");
                break;
            default:
                views = invite(context, look, size, R.string.widget_conferir, R.string.widget_conferir_sobre, "?");
        }
        views.setOnClickPendingIntent(android.R.id.background, open(context, target(data)));
        return views;
    }

    /** Margem e letra deste tamanho de widget: tudo o que é medido depois parte daqui. */
    void fit(Context context, SizeF size) {
        Resources res = context.getResources();
        font = res.getConfiguration().fontScale;
        density = res.getDisplayMetrics().density;
        low = size.getHeight() < 130;
        float corner = res.getDimension(R.dimen.widget_canto) / density;
        margin = low ? 16 : Math.max(16, Math.round(corner - (corner - 14) * 0.707f));
    }

    /** Respiro em dp, por dentro da peça: vale em qualquer Android, e a margem do layout só muda do 12 em diante. */
    void pad(RemoteViews views, int id, float left, float top, float right, float bottom) {
        views.setViewPadding(id, Math.round(left * density), Math.round(top * density), Math.round(right * density), Math.round(bottom * density));
    }

    /** Sem permissão nem endereço aberto pra outros apps: o destino é a nossa própria tela. */
    static PendingIntent open(Context context, String page) {
        Intent open = new Intent(Intent.ACTION_VIEW, Uri.parse("com.moodometro.app://" + page), context, MainActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(context, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Sem login, sem par ou com a chave trocada: só um convite pra abrir o app. O médio explica melhor. */
    RemoteViews invite(Context context, Look look, SizeF size, int title, int about, String sign) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_humor);
        back(views, look.side);
        side(views, look, size, context.getString(R.string.widget_app), sign, context.getString(title), "", context.getString(R.string.widget_toque));
        ring(views, look.line, true);
        return views;
    }

    static void back(RemoteViews views, int color) {
        views.setInt(R.id.widget_fundo, "setColorFilter", color);
    }

    /**
     * O humor do par. A cor cheia é só do humor de hoje; o de outro dia fica num fundo neutro, com a cor
     * em volta do emoji e a data. Devolve a cor do fundo, que cada modelo pinta no lugar dele.
     */
    int mood(Context context, RemoteViews views, JSONObject data, Look look, SizeF size, int neutral, boolean stale) {
        JSONObject mood = data.optJSONObject("humor");
        if (mood == null) {
            side(views, look, size, top(context, R.string.widget_par), "–", context.getString(R.string.widget_sem_humor), "", context.getString(R.string.widget_por_enquanto));
            ring(views, look.line, true);
            return neutral;
        }
        String at = text(data, "humorEm");
        boolean today = today(at);
        String topic = stale ? "" : text(data, "assunto");
        float bubble = side(
            views,
            look,
            size,
            top(context, today ? R.string.widget_par : R.string.widget_ultimo),
            text(mood, "emoji"),
            text(mood, "nome"),
            topic,
            hour(at)
        );
        views.setTextColor(R.id.widget_humor, today ? look.onMood : look.text);
        if (!today) {
            ring(views, look.mood, false);
            return neutral;
        }
        for (int id : new int[] { R.id.widget_topo, R.id.widget_assunto, R.id.widget_hora }) views.setTextColor(id, look.onMood);
        views.setViewVisibility(R.id.widget_anel, View.GONE);
        // Sem anel em volta, o emoji cresce e encosta na margem. O desenho dele começa um pouco pra dentro
        // da própria caixa: a caixa vai mais pra esquerda, pra ele alinhar com a letra.
        float zoom = zoom(size);
        if (bubble <= RING * zoom) bubble = Math.min(EMOJI * zoom, bubble);
        pad(views, R.id.widget_bolha_lugar, INSET * zoom - 0.085f * bubble, 0, 0, 0);
        views.setInt(R.id.widget_emoji, "setGravity", Gravity.BOTTOM | Gravity.START);
        views.setTextViewTextSize(R.id.widget_emoji, TypedValue.COMPLEX_UNIT_DIP, 0.86f * bubble);
        if (Build.VERSION.SDK_INT >= 31) {
            views.setViewLayoutWidth(R.id.widget_bolha, 1.2f * bubble, TypedValue.COMPLEX_UNIT_DIP);
            views.setViewLayoutHeight(R.id.widget_bolha, bubble, TypedValue.COMPLEX_UNIT_DIP);
        }
        return look.mood;
    }

    String top(Context context, int usual) {
        if (!news.isEmpty()) return news;
        if (!who.isEmpty() && (usual == R.string.widget_par || usual == R.string.widget_ultimo)) return who;
        return context.getString(usual);
    }

    /** Emoji, título e as linhas de baixo. Sem altura pra tudo, sai primeiro o assunto e depois o topo. Devolve o lado do emoji. */
    float side(RemoteViews views, Look look, SizeF size, String top, String icon, String title, String topic, String below) {
        float zoom = zoom(size);
        float wide = sideWidth(size);
        // O nome do humor é o principal: diminui até 60% e, se ainda não couber, usa duas linhas no lugar do assunto.
        float titleSp = (size.getWidth() / zoom < 130 ? 16 : titleSize(title)) * zoom;
        float fits = wide / measure(title, titleSp, true);
        // Palavra única aguenta um pouco mais: partida no meio fica pior que pequena.
        float least = title.trim().contains(" ") ? 0.6f : 0.44f;
        float half = Math.max(0.6f, Math.min(1, fits * 1.7f));
        float extra = 1.2f * font * titleSp * half / zoom;
        // Sem altura pra segunda linha, ela esmagaria o emoji: fica uma só, menor.
        boolean twoLines = fits < least && room(size, 0) - extra >= 20;
        if (!twoLines) extra = 0;
        titleSp *= twoLines ? half : Math.max(0.36f, Math.min(1, fits));
        if (twoLines || !hasTopic(size)) topic = "";
        boolean hasTop = room(size, 1) - extra >= LEAST;
        // A novidade não some por falta de altura: fica no lugar da hora.
        if (!hasTop && !news.isEmpty() && top.equals(news)) below = news;
        put(views, R.id.widget_topo, hasTop ? top : "", look.soft);
        put(views, R.id.widget_emoji, icon, look.soft);
        put(views, R.id.widget_humor, title, look.text);
        put(views, R.id.widget_assunto, topic, look.soft);
        views.setInt(R.id.widget_humor, "setMaxLines", twoLines ? 2 : 1);
        if (hasTop && top.equals(news)) below(views, R.id.widget_topo, top, look.soft, 13 * zoom, wide);
        else grow(views, zoom, R.id.widget_topo, 13);
        grow(views, 1, R.id.widget_humor, titleSp);
        grow(views, zoom, R.id.widget_assunto, 13);
        below(views, R.id.widget_hora, below, look.soft, 13 * zoom, wide);
        float inset = INSET * zoom;
        pad(views, R.id.widget_lado, margin - inset, margin, sideEnd(), margin);
        pad(views, R.id.widget_topo, inset, 0, 0, 0);
        pad(views, R.id.widget_bolha_lugar, inset, 0, 0, 0);
        pad(views, R.id.widget_humor, inset, (low ? 2 : 4) * zoom, 0, 0);
        pad(views, R.id.widget_assunto, inset, 0, 0, 0);
        pad(views, R.id.widget_hora, inset, (low ? 3 : 8) * zoom, 0, 0);
        // O sistema aproveita a tela anterior do widget: o que um estado muda, este precisa desfazer.
        views.setViewVisibility(R.id.widget_anel, View.VISIBLE);
        views.setInt(R.id.widget_emoji, "setGravity", Gravity.CENTER);
        float bubble = bubble(size, topic, extra);
        views.setTextViewTextSize(R.id.widget_emoji, TypedValue.COMPLEX_UNIT_DIP, bubble / 2);
        // A bolinha só muda de tamanho do Android 12 em diante; antes fica no tamanho do layout.
        if (Build.VERSION.SDK_INT < 31) return bubble;
        views.setViewLayoutWidth(R.id.widget_bolha, bubble, TypedValue.COMPLEX_UNIT_DIP);
        views.setViewLayoutHeight(R.id.widget_bolha, bubble, TypedValue.COMPLEX_UNIT_DIP);
        return bubble;
    }

    /** A linha da hora nunca corta: perde o "hoje," (ou o dia da semana) e, em último caso, diminui. */
    void below(RemoteViews views, int id, String text, int color, float sp, float wide) {
        int comma = text.indexOf(", ");
        if (comma > 0 && measure(text, sp, false) > wide) text = text.substring(comma + 2);
        put(views, id, text, color);
        grow(views, 1, id, sp * Math.min(1, wide / Math.max(1, measure(text, sp, false))));
    }

    /** Largura do texto em dp, já com a letra que a pessoa escolheu no Android. A sobra cobre a diferença entre fontes. */
    private float measure(String text, float sp, boolean bold) {
        Paint pen = new Paint();
        pen.setTypeface(Typeface.create("sans-serif-medium", bold ? Typeface.BOLD : Typeface.NORMAL));
        pen.setTextSize(sp * font);
        return Math.max(1, pen.measureText(text) * 1.08f);
    }

    /** O que sobra de altura pro emoji, depois da margem e dos textos. */
    private float bubble(SizeF size, String topic, float extra) {
        float room = room(size, 1) - extra;
        if (room >= LEAST && hasTopic(size) && !topic.isEmpty()) room = room(size, 2);
        if (room < LEAST) room = room(size, 0) - extra;
        // Espaço alto e vazio em cima: o emoji ocupa a maior parte, até a largura do lado.
        float most = Math.max(RING, Math.min(0.7f * room, sideWidth(size) / zoom(size) / 1.2f));
        return zoom(size) * Math.max(20, Math.min(most, room));
    }

    /** Altura livre com o nome, a hora e mais `lines` linhas pequenas. A letra grande do sistema ocupa mais. */
    private float room(SizeF size, int lines) {
        return (size.getHeight() - 2 * margin) / zoom(size) - (low ? 7 : 18) - font * (1.2f * titleSize("") + 15.5f * (1 + lines));
    }

    private boolean hasTopic(SizeF size) {
        return room(size, 2) >= LEAST;
    }

    /** Nome comprido de humor criado pela pessoa diminui antes de cortar. */
    float titleSize(String title) {
        return title.length() < 11 ? 18 : 16;
    }

    /** Anel em volta do emoji: cheio na cor do humor, ou tracejado quando não há nada pra mostrar. */
    static void ring(RemoteViews views, int color, boolean dashed) {
        int side = 160;
        Bitmap bitmap = Bitmap.createBitmap(side, side, Bitmap.Config.ARGB_8888);
        Paint pen = new Paint(Paint.ANTI_ALIAS_FLAG);
        pen.setStyle(Paint.Style.STROKE);
        pen.setColor(color);
        pen.setStrokeWidth(dashed ? 6 : 12);
        if (dashed) pen.setPathEffect(new DashPathEffect(new float[] { 16, 12 }, 0));
        new Canvas(bitmap).drawCircle(side / 2f, side / 2f, side / 2f - 6, pen);
        views.setImageViewBitmap(R.id.widget_anel, bitmap);
    }

    /** Quanto dá pra crescer num espaço maior que o da folha (150 de altura), pra não sobrar vazio em tablet. */
    float zoom(SizeF size) {
        return Math.max(1, Math.min(1.8f, Math.min(size.getWidth() / width(), size.getHeight() / 155)));
    }

    static void grow(RemoteViews views, float zoom, int id, float sp) {
        views.setTextViewTextSize(id, TypedValue.COMPLEX_UNIT_SP, sp * zoom);
    }

    /** Texto vazio some e devolve o espaço. */
    static void put(RemoteViews views, int id, String text, int color) {
        views.setTextViewText(id, text);
        views.setTextColor(id, color);
        views.setViewVisibility(id, text.isEmpty() ? View.GONE : View.VISIBLE);
    }

    /** optString devolve a palavra "null" quando o valor é nulo. */
    static String text(JSONObject data, String key) {
        return data.isNull(key) ? "" : data.optString(key);
    }

    /** O retrato é velho demais pra confiar no recado e no desenho. Sem hora, conta como velho. */
    static boolean stale(JSONObject data) {
        try {
            return System.currentTimeMillis() - Instant.parse(text(data, "vistoEm")).toEpochMilli() > STALE;
        } catch (Exception e) {
            return true;
        }
    }

    static boolean today(String iso) {
        try {
            return Instant.parse(iso).atZone(ZoneId.systemDefault()).toLocalDate().equals(LocalDate.now());
        } catch (Exception e) {
            return false;
        }
    }

    /** "hoje, 14:20" ou "sáb., 13/12". Nunca "há 5 min": o sistema redesenha quando quer, e a conta mentiria. */
    static String hour(String iso) {
        try {
            String pattern = today(iso) ? "'hoje,' HH:mm" : "EEE, dd/MM";
            return DateTimeFormatter.ofPattern(pattern, new Locale("pt", "BR")).withZone(ZoneId.systemDefault()).format(Instant.parse(iso));
        } catch (Exception e) {
            return "";
        }
    }

    /** As cores do tema escolhido no app; antes da primeira vez, as da abertura. */
    static final class Look {

        final int back, side, line, text, soft, mood, onMood;

        Look(Context context, JSONObject colors) {
            back = color(colors, "fundo", context.getColor(R.color.splash_bg));
            side = color(colors, "lado", context.getColor(R.color.splash_bg));
            line = color(colors, "borda", context.getColor(R.color.widget_texto));
            text = color(colors, "texto", context.getColor(R.color.widget_texto));
            soft = color(colors, "suave", context.getColor(R.color.widget_texto));
            mood = color(colors, "humor", context.getColor(R.color.splash_face));
            onMood = color(colors, "sobreHumor", context.getColor(R.color.splash_ink));
        }

        private static int color(JSONObject colors, String key, int fallback) {
            try {
                return Color.parseColor(colors.getString(key));
            } catch (Exception e) {
                return fallback;
            }
        }
    }
}

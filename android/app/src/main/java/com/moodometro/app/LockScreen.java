package com.moodometro.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.graphics.Bitmap;
import android.os.Build;
import java.time.Duration;
import java.time.ZonedDateTime;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Tela de bloqueio: qualquer pessoa lê sem desbloquear. Sai só o humor do par; o recado e o desenho, se a
 * pessoa ligou no Perfil. O assunto do humor nunca aparece aqui.
 */
final class LockScreen {

    private static final String CHANNEL = "tela_bloqueio";
    private static final int CARD = 1;

    private LockScreen() {}

    /** Cópia do retrato só com o que pode ir pra tela de bloqueio. Recado e desenho: um dos dois, o mais novo. */
    static JSONObject allowed(JSONObject data) {
        try {
            JSONObject out = new JSONObject(data.toString());
            JSONObject lock = data.optJSONObject("bloqueio");
            JSONObject note = lock == null ? null : lock.optJSONObject("recado");
            JSONObject drawing = lock != null && lock.optBoolean("desenho") ? data.optJSONObject("desenho") : null;
            if (note != null && drawing != null) {
                // Horas no mesmo formato: a ordem do texto é a ordem do tempo.
                if (MoodWidget.text(drawing, "em").compareTo(MoodWidget.text(note, "em")) > 0) note = null;
                else drawing = null;
            }
            for (String key : new String[] { "assunto", "recado", "desenho", "bloqueio", "sininho", "nome", "pessoas", "lista" }) out.remove(key);
            out.put("recadoEscondido", false).putOpt("recado", note).putOpt("desenho", drawing);
            return out;
        } catch (JSONException e) {
            return new JSONObject();
        }
    }

    /**
     * Aviso sem som, pra quem não tem widget na tela de bloqueio. Só com humor de hoje, e some à meia-noite:
     * ninguém redesenha um aviso parado, e ele diria que o par "está" como estava ontem.
     */
    static void update(Context context) {
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        JSONObject data = WidgetStore.read(context);
        JSONObject lock = data.optJSONObject("bloqueio");
        JSONObject mood = data.optJSONObject("humor");
        String at = MoodWidget.text(data, "humorEm");
        boolean show = data.optString("estado").equals("ok") && lock != null && lock.optBoolean("aviso") && mood != null && MoodWidget.today(at);
        if (!show) {
            manager.cancel(CARD);
            return;
        }
        // Importância normal, mas muda: o Android 17 esconde da tela de bloqueio os avisos de importância baixa.
        NotificationChannel channel = new NotificationChannel(CHANNEL, context.getString(R.string.aviso_canal), NotificationManager.IMPORTANCE_DEFAULT);
        channel.setSound(null, null);
        channel.enableVibration(false);
        channel.setDescription(context.getString(R.string.aviso_canal_sobre));
        channel.setShowBadge(false);
        manager.createNotificationChannel(channel);

        JSONObject safe = allowed(data);
        String title = context.getString(R.string.aviso_humor, MoodWidget.text(mood, "nome"), MoodWidget.text(mood, "emoji")).trim();
        JSONObject note = MoodWidget.stale(data) ? null : safe.optJSONObject("recado");
        JSONObject drawing = MoodWidget.stale(data) ? null : safe.optJSONObject("desenho");
        boolean news = data.optBoolean("novidade");
        String text = news ? context.getString(R.string.widget_novidade) : MoodWidget.hour(at);
        Notification.Builder card = base(context, title);
        if (news) card.setSubText(text);
        if (note != null) {
            text = WidgetRecado.body(context, note);
            card.setStyle(new Notification.BigTextStyle().bigText(text));
        } else if (drawing != null) {
            Bitmap picture = WidgetDesenho.paint(drawing.optJSONArray("tracos"), WidgetDesenho.SIDE, true);
            text = context.getString(R.string.aviso_desenho);
            card.setLargeIcon(picture).setStyle(new Notification.BigPictureStyle().bigPicture(picture).bigLargeIcon((Bitmap) null));
        }
        card
            .setContentText(text)
            .setContentIntent(MoodWidget.open(context, "janela"))
            // Fica fixo, como um estado: o Xiaomi tira da tela de bloqueio o aviso comum que já foi visto. Sai pela chave no Perfil.
            .setOngoing(true)
            // Quem mandou o Android esconder conteúdo na tela de bloqueio vê só esta outra versão.
            .setVisibility(Notification.VISIBILITY_PRIVATE)
            .setPublicVersion(base(context, context.getString(R.string.aviso_escondido)).setContentText(context.getString(R.string.aviso_escondido_sobre)).build())
            .setTimeoutAfter(untilMidnight());
        manager.notify(CARD, card.build());
    }

    private static Notification.Builder base(Context context, String title) {
        return new Notification.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_aviso)
            .setContentTitle(title)
            .setShowWhen(false)
            .setOnlyAlertOnce(true)
            // Fica só neste aparelho: nada de relógio ou outro espelho.
            .setLocalOnly(true);
    }

    private static long untilMidnight() {
        ZonedDateTime now = ZonedDateTime.now();
        return Duration.between(now, now.toLocalDate().plusDays(1).atStartOfDay(now.getZone())).toMillis();
    }

    /** O Android 16 trouxe os widgets na tela de bloqueio; cada fabricante decide se usa. */
    static boolean hasWidgets() {
        return Build.VERSION.SDK_INT >= 36;
    }
}

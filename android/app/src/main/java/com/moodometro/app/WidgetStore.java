package com.moodometro.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.AtomicFile;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import org.json.JSONObject;

/**
 * O retrato que o app deixa pros widgets (src/app/core/widget-snapshot.ts). Fica só neste aparelho:
 * arquivo interno do app, fora do backup. Nada daqui vai pro log.
 */
final class WidgetStore {

    /** O desenho some depois disto, mesmo sem abrir o app (DRAWING_LIFE_MS, em backend/types.ts). */
    private static final long DRAWING_LIFE = 30 * 24 * 60 * 60 * 1000L;

    private WidgetStore() {}

    private static AtomicFile file(Context context) {
        return new AtomicFile(new File(context.getNoBackupFilesDir(), "widget.json"));
    }

    /** A hora do último toque no sininho que o WidgetNews viu. O endereço fica só no retrato. */
    private static AtomicFile rung(Context context) {
        return new AtomicFile(new File(context.getNoBackupFilesDir(), "sininho.txt"));
    }

    static synchronized void save(Context context, String json) throws IOException {
        String before = address(read(context));
        write(file(context), json);
        // Saiu da conta, desfez o par ou trocou de sininho: a hora guardada não vale mais.
        if (!before.equals(address(read(context)))) rung(context).delete();
    }

    /** Guarda o toque, se o sininho ainda for o mesmo de quando a busca começou. Diz se a tela precisa mudar. */
    static synchronized boolean ring(Context context, String url, String at) {
        JSONObject before = read(context);
        if (!url.equals(address(before))) return false;
        try {
            write(rung(context), at);
        } catch (IOException e) {
            return false;
        }
        return read(context).optBoolean("novidade") != before.optBoolean("novidade");
    }

    private static String address(JSONObject data) {
        JSONObject bell = data.optJSONObject("sininho");
        return bell == null ? "" : MoodWidget.text(bell, "url");
    }

    /** Tocou depois do que o app já viu. O banco manda mais casas que o app: a conta é em milésimos. */
    private static boolean news(Context context, JSONObject bell) {
        if (bell == null) return false;
        try {
            long at = Instant.parse(new String(rung(context).readFully(), StandardCharsets.UTF_8)).toEpochMilli();
            return bell.isNull("visto") || at > Instant.parse(bell.getString("visto")).toEpochMilli();
        } catch (Exception e) {
            return false;
        }
    }

    private static void write(AtomicFile file, String json) throws IOException {
        FileOutputStream out = file.startWrite();
        try {
            out.write(json.getBytes(StandardCharsets.UTF_8));
            file.finishWrite(out);
        } catch (IOException e) {
            file.failWrite(out);
            throw e;
        }
    }

    /** Sem arquivo, ou com um que não dá pra ler, é como quem ainda não entrou. */
    static synchronized JSONObject read(Context context) {
        try {
            JSONObject data = trim(new JSONObject(new String(file(context).readFully(), StandardCharsets.UTF_8)));
            data.put("novidade", news(context, data.optJSONObject("sininho")));
            return data;
        } catch (Exception e) {
            return new JSONObject();
        }
    }

    /** Tira o desenho vencido, e o recado que era desenho vencido. */
    private static JSONObject trim(JSONObject data) {
        if (expired(data.optJSONObject("desenho"))) data.remove("desenho");
        JSONObject note = data.optJSONObject("recado");
        if (note != null && note.optBoolean("desenho") && expired(note)) data.remove("recado");
        return data;
    }

    /**
     * O que mostra um widget em que a pessoa escolheu alguém (`chave`, o widgetKey do app). Sem escolha: o de sempre, o namoro.
     * Conexão que não está mais no arquivo (desfeita, bloqueada): estado "escolher", sem nada do que tinha.
     */
    static synchronized JSONObject read(Context context, String chave) {
        JSONObject data = read(context);
        String estado = data.optString("estado");
        if (chave == null || estado.isEmpty() || estado.equals("sem_login")) return data;
        try {
            JSONObject all = data.optJSONObject("pessoas");
            JSONObject one = all == null ? null : all.optJSONObject(chave);
            JSONObject out = one == null ? new JSONObject().put("estado", "escolher") : trim(new JSONObject(one.toString()));
            JSONObject colors = data.optJSONObject("cores");
            if (colors != null) {
                colors = new JSONObject(colors.toString());
                if (out.has("corHumor")) colors.put("humor", out.getString("corHumor"));
                out.put("cores", colors);
            }
            out.putOpt("vistoEm", data.opt("vistoEm"));
            // Só o namoro tem sininho, e é o mesmo do retrato.
            out.put("novidade", !address(out).isEmpty() && address(out).equals(address(data)) && data.optBoolean("novidade"));
            return out;
        } catch (Exception e) {
            return new JSONObject();
        }
    }

    private static SharedPreferences choices(Context context) {
        return context.getSharedPreferences("widget_escolha", Context.MODE_PRIVATE);
    }

    /** De quem é cada widget, pelo número que o Android deu a ele. `null`: o de sempre. */
    static String choice(Context context, int id) {
        return choices(context).getString("w" + id, null);
    }

    static void choose(Context context, int id, String chave) {
        SharedPreferences.Editor edit = choices(context).edit();
        if (chave == null) edit.remove("w" + id);
        else edit.putString("w" + id, chave);
        edit.commit();
    }

    static void forget(Context context, int[] ids) {
        SharedPreferences.Editor edit = choices(context).edit();
        for (int id : ids) edit.remove("w" + id);
        edit.apply();
    }

    /** Sem hora ainda (acabou de chegar) não conta como vencido. */
    private static boolean expired(JSONObject drawing) {
        try {
            return Instant.parse(drawing.getString("em")).toEpochMilli() < System.currentTimeMillis() - DRAWING_LIFE;
        } catch (Exception e) {
            return false;
        }
    }
}

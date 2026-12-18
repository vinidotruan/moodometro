package com.moodometro.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.os.Bundle;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * De quem é este widget: abre ao pôr o widget na tela e depois em "Configurar" (tocar e segurar). A lista vem do retrato
 * que o app deixou (só o primeiro nome de cada conexão confirmada pelos dois). Sem escolha, o widget mostra o namoro.
 */
public class WidgetEscolha extends Activity {

    private int id = AppWidgetManager.INVALID_APPWIDGET_ID;

    static PendingIntent open(Context context, int id) {
        Intent intent = new Intent(AppWidgetManager.ACTION_APPWIDGET_CONFIGURE, null, context, WidgetEscolha.class)
            .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
        return PendingIntent.getActivity(context, id, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        Bundle extras = getIntent().getExtras();
        if (extras != null) id = extras.getInt(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
        // Sair sem escolher, na hora de pôr o widget, desiste dele, como em qualquer widget do Android.
        setResult(RESULT_CANCELED, answer());
        if (id == AppWidgetManager.INVALID_APPWIDGET_ID) {
            finish();
            return;
        }
        JSONObject data = WidgetStore.read(this);
        JSONArray list = "sem_login".equals(data.optString("estado", "sem_login")) ? null : data.optJSONArray("lista");
        boolean night = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        AlertDialog.Builder dialog = new AlertDialog.Builder(this, night ? android.R.style.Theme_DeviceDefault_Dialog_Alert : android.R.style.Theme_DeviceDefault_Light_Dialog_Alert)
            .setTitle(R.string.escolha_titulo)
            .setOnCancelListener(d -> finish());
        if (list == null || list.length() == 0) {
            dialog.setMessage(R.string.escolha_vazia).setPositiveButton(android.R.string.ok, (d, w) -> done(null));
        } else {
            List<String> keys = new ArrayList<>();
            List<String> labels = new ArrayList<>();
            keys.add(null);
            labels.add(getString(R.string.escolha_auto));
            for (int i = 0; i < list.length(); i++) {
                JSONObject one = list.optJSONObject(i);
                if (one == null) continue;
                keys.add(MoodWidget.text(one, "chave"));
                boolean friend = "amizade".equals(MoodWidget.text(one, "tipo"));
                labels.add(getString(R.string.escolha_item, MoodWidget.text(one, "nome"), getString(friend ? R.string.widget_amizade : R.string.escolha_namoro)));
            }
            String now = WidgetStore.choice(this, id);
            int checked = Math.max(0, keys.indexOf(now));
            dialog.setSingleChoiceItems(labels.toArray(new String[0]), checked, (d, w) -> done(keys.get(w)));
        }
        dialog.show();
    }

    private Intent answer() {
        return new Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id);
    }

    private void done(String chave) {
        WidgetStore.choose(this, id, chave);
        MoodWidget.updateAll(this);
        setResult(RESULT_OK, answer());
        finish();
    }
}

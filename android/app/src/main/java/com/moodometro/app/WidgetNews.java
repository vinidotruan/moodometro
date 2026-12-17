package com.moodometro.app;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;

/**
 * "Tem novidade" sem abrir o app: de tempos em tempos olha a hora do último toque no sininho (Bell, em
 * backend/types.ts). Só a hora vem da internet; o que o par mandou continua chegando só pelo app.
 * O Android escolhe quando rodar, e espera mais se o app anda pouco usado. Nada daqui vai pro log.
 */
public class WidgetNews extends JobService {

    private static final int JOB = 1;
    private static final long EVERY = 60 * 60 * 1000L;
    private static final int TIMEOUT = 10_000;
    /** A resposta tem umas 300 letras; mais que isto não é ela. */
    private static final int MOST = 4096;

    /** Liga quando há sininho e onde mostrar o aviso; senão desliga. */
    static void plan(Context context) {
        JobScheduler jobs = context.getSystemService(JobScheduler.class);
        if (url(context).isEmpty() || !shown(context)) jobs.cancel(JOB);
        else if (jobs.getPendingJob(JOB) == null) {
            jobs.schedule(
                new JobInfo.Builder(JOB, new ComponentName(context, WidgetNews.class))
                    .setPeriodic(EVERY)
                    .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                    .build()
            );
        }
    }

    private static boolean shown(Context context) {
        JSONObject lock = WidgetStore.read(context).optJSONObject("bloqueio");
        if (lock != null && lock.optBoolean("aviso")) return true;
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        for (Class<?> widget : MoodWidget.ALL) if (manager.getAppWidgetIds(new ComponentName(context, widget)).length > 0) return true;
        return false;
    }

    private static String url(Context context) {
        JSONObject bell = WidgetStore.read(context).optJSONObject("sininho");
        return bell == null ? "" : MoodWidget.text(bell, "url");
    }

    @Override
    public boolean onStartJob(JobParameters params) {
        Context context = getApplicationContext();
        new Thread(() -> {
            String url = url(context);
            String at = url.isEmpty() ? "" : fetch(url);
            if (!at.isEmpty() && WidgetStore.ring(context, url, at)) {
                MoodWidget.updateAll(context);
                LockScreen.update(context);
            }
            jobFinished(params, false);
        }).start();
        return true;
    }

    /** Sem internet no meio do caminho: fica pra próxima hora. */
    @Override
    public boolean onStopJob(JobParameters params) {
        return false;
    }

    /** A hora do último toque; vazio se ninguém tocou ainda ou se não deu pra saber. */
    private static String fetch(String url) {
        HttpURLConnection call = null;
        try {
            call = (HttpURLConnection) new URL(url).openConnection();
            call.setConnectTimeout(TIMEOUT);
            call.setReadTimeout(TIMEOUT);
            call.setUseCaches(false);
            if (call.getResponseCode() != 200) return "";
            byte[] body = new byte[MOST];
            int size = 0;
            try (InputStream in = call.getInputStream()) {
                for (int n; size < MOST && (n = in.read(body, size, MOST - size)) > 0; ) size += n;
            }
            JSONObject bell = new JSONObject(new String(body, 0, size, StandardCharsets.UTF_8));
            return bell.getJSONObject("fields").getJSONObject("at").getString("timestampValue");
        } catch (Exception e) {
            return "";
        } finally {
            if (call != null) call.disconnect();
        }
    }
}

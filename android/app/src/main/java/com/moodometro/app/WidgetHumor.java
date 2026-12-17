package com.moodometro.app;

import android.content.Context;
import android.util.SizeF;
import android.widget.RemoteViews;
import org.json.JSONObject;

/** Pequeno: só o humor do par. */
public class WidgetHumor extends MoodWidget {

    @Override
    RemoteViews draw(Context context, JSONObject data, Look look, SizeF size, boolean stale) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_humor);
        back(views, mood(context, views, data, look, size, look.back, stale));
        return views;
    }
}

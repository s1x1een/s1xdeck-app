package de.s1x.deck;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** The notification that stays while the PC is connected. It also keeps the connection alive while another app is in front. */
public class Connected extends Service {
    static final int ID = 1;
    static final Handler main = new Handler(Looper.getMainLooper());
    static Connected running;
    static String title = "", text = "", parts = "[]"; // parts: [{ kind, name, value, more, load, alert }], what the notification shows with symbols

    /** An empty title takes the notification away. */
    static void show(Context c, String newTitle, String newText, String newParts) {
        if (Build.VERSION.SDK_INT >= 33 && c.checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) return;
        boolean same = running != null && title.equals(newTitle) && text.equals(newText) && parts.equals(newParts);
        title = newTitle;
        text = newText;
        parts = newParts;
        if (title.isEmpty()) { c.stopService(new Intent(c, Connected.class)); return; }
        main.removeCallbacksAndMessages(null);
        if (running != null) { if (!same) running.post(); return; }
        try { c.startForegroundService(new Intent(c, Connected.class)); }
        catch (IllegalStateException e) { title = ""; } // not allowed from the background, the next message in front does it
    }

    /** The PC is gone. It gets ten minutes to come back, then the phone may sleep again. */
    static void lost(Context c) {
        if (running == null) return;
        show(c, MainActivity.text(c, "Nicht verbunden", "Not connected"), MainActivity.text(c, "Suche deinen PC …", "Looking for your PC …"), "[]");
        main.postDelayed(() -> c.stopService(new Intent(c, Connected.class)), 10 * 60_000);
    }

    void post() {
        NotificationManager all = getSystemService(NotificationManager.class);
        all.createNotificationChannel(new NotificationChannel("connected", MainActivity.text(this, "Verbindung", "Connection"), NotificationManager.IMPORTANCE_LOW)); // silent
        Notification.Builder b = new Notification.Builder(this, "connected").setSmallIcon(R.drawable.note).setColor(getColor(R.color.red)).setContentTitle(title).setContentText(text)
            .setOngoing(true).setOnlyAlertOnce(true).setShowWhen(false).setVisibility(Notification.VISIBILITY_PUBLIC)
            .setContentIntent(PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE))
            .setDeleteIntent(PendingIntent.getService(this, 0, new Intent(this, Connected.class), PendingIntent.FLAG_IMMUTABLE)); // since Android 14 it can be swiped away: come back
        try {
            JSONArray list = new JSONArray(parts);
            if (list.length() > 0) b.setSubText(title).setStyle(new Notification.DecoratedCustomViewStyle()).setCustomContentView(small(list)).setCustomBigContentView(big(list));
        } catch (JSONException e) { } // then it stays with the plain text
        Notification n = b.build();
        if (Build.VERSION.SDK_INT >= 29) startForeground(ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE); else startForeground(ID, n);
    }

    RemoteViews one(int layout, JSONObject p) throws JSONException {
        RemoteViews v = new RemoteViews(getPackageName(), layout);
        boolean alert = p.optBoolean("alert");
        v.setImageViewResource(R.id.icon, icon(p.getString("kind"), alert));
        v.setInt(R.id.icon, "setColorFilter", getColor(alert ? R.color.red : R.color.quiet));
        if (alert) v.setTextColor(R.id.value, getColor(R.color.red));
        return v;
    }

    /** One row has room for four of them. What has no short number, such as the song, only stands in the big one. */
    RemoteViews small(JSONArray all) throws JSONException {
        RemoteViews v = new RemoteViews(getPackageName(), R.layout.note_small);
        for (int i = 0, n = 0; i < all.length() && n < 4; i++) {
            JSONObject p = all.getJSONObject(i);
            String value = p.optString("value");
            if (value.isEmpty() && !p.optString("kind").equals("mic")) continue;
            RemoteViews chip = one(R.layout.note_chip, p);
            chip.setTextViewText(R.id.value, value);
            v.addView(R.id.all, chip);
            n++;
        }
        return v;
    }

    /** Android cuts it off after about eight lines. */
    RemoteViews big(JSONArray all) throws JSONException {
        RemoteViews v = new RemoteViews(getPackageName(), R.layout.note_big);
        for (int i = 0; i < Math.min(8, all.length()); i++) {
            JSONObject p = all.getJSONObject(i);
            RemoteViews row = one(R.layout.note_row, p);
            row.setTextViewText(R.id.name, p.optString("name"));
            boolean bar = p.has("load") && !p.isNull("load");
            if (bar) row.setProgressBar(R.id.load, 100, p.getInt("load"), false);
            else {
                row.setViewVisibility(R.id.load, View.GONE);
                row.setViewVisibility(R.id.value, View.GONE);
                row.setViewVisibility(R.id.words, View.VISIBLE);
            }
            row.setTextViewText(bar ? R.id.value : R.id.words, p.optString("more"));
            v.addView(R.id.all, row);
        }
        return v;
    }

    static int icon(String kind, boolean off) {
        switch (kind) {
            case "phones": return R.drawable.s_phones;
            case "live": return R.drawable.s_live;
            case "cpu": return R.drawable.s_cpu;
            case "gpu": return R.drawable.s_gpu;
            case "ram": return R.drawable.s_ram;
            case "volume": return off ? R.drawable.s_volume_off : R.drawable.s_volume;
            case "mic": return off ? R.drawable.s_mic_off : R.drawable.s_mic;
            case "game": return R.drawable.s_game;
            case "song": return R.drawable.s_song;
            default: return R.drawable.s_claude;
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int id) {
        running = this;
        post(); // always, or Android ends the app
        if (title.isEmpty()) stopSelf();
        return START_NOT_STICKY;
    }

    /** Closed in the list of apps: the page with the connection is gone. */
    @Override
    public void onTaskRemoved(Intent root) { stopSelf(); }

    @Override
    public void onDestroy() {
        running = null;
        main.removeCallbacksAndMessages(null);
    }

    @Override
    public IBinder onBind(Intent intent) { return null; }
}

package com.lifeatlas.app;

import android.content.Context;
import android.content.SharedPreferences;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.Set;

/** Private, durable queue. Never remove events until the web ledger acknowledges them. */
final class BankNotificationStore {
    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences("bank_notification_tracker", Context.MODE_PRIVATE);
    }
    static boolean enabled(Context context) { return prefs(context).getBoolean("enabled", false); }
    static synchronized void setEnabled(Context context, boolean enabled) {
        SharedPreferences.Editor change = prefs(context).edit().putBoolean("enabled", enabled);
        if (enabled && isFinance(context) && prefs(context).getLong("captureStart", 0) == 0)
            change.putLong("captureStart", System.currentTimeMillis());
        if (!change.commit()) throw new IllegalStateException("Could not save tracking preference");
    }
    static boolean isFinance(Context context) { return "com.lifeatlas.finance".equals(context.getPackageName()); }
    private static boolean encryptedQueue(Context context) { return isFinance(context); }
    // Existing installs without a cutoff start from the upgrade, never from their old inbox.
    static synchronized long captureStart(Context context) {
        long start = prefs(context).getLong("captureStart", 0);
        if (start == 0 && enabled(context) && isFinance(context)) {
            start = System.currentTimeMillis();
            if (!prefs(context).edit().putLong("captureStart", start).commit()) throw new IllegalStateException("Could not save capture start");
        }
        return start;
    }
    static synchronized long checkpoint(Context context, String key) { return prefs(context).getLong(key, 0); }
    static synchronized boolean saveScan(Context context, long start, long date, long id, long completed) {
        if (!enabled(context) || start != captureStart(context)) return false;
        return prefs(context).edit().putLong("smsScanDate", date).putLong("smsScanId", id).putLong("smsScanCompleted", completed).commit();
    }
    private static String serializeQueue(Context context, JSONArray queue) {
        try { return encryptedQueue(context) ? FinanceSmsQueueCipher.encrypt(queue.toString()) : queue.toString(); }
        catch (Exception e) { throw new IllegalStateException("Could not protect bank alert queue", e); }
    }
    static synchronized JSONArray pending(Context context) {
        try { String stored = prefs(context).getString("queue", null); return new JSONArray(stored == null ? "[]" : encryptedQueue(context) ? FinanceSmsQueueCipher.decrypt(stored) : stored); }
        catch (Exception e) { throw new IllegalStateException("Could not read bank alert queue", e); }
    }
    static synchronized boolean enqueue(Context context, JSONObject event) {
        JSONArray queue = pending(context);
        if (prefs(context).getStringSet("acknowledged", java.util.Collections.emptySet()).contains(event.optString("id"))) return false;
        for (int i = 0; i < queue.length(); i++) {
            if (queue.optJSONObject(i).optString("id").equals(event.optString("id"))) return false;
        }
        if (queue.length() >= 1000) { error(context, "Bank alert queue is full. Open Finance to import pending alerts."); return false; }
        queue.put(event);
        boolean saved = prefs(context).edit().putString("queue", serializeQueue(context, queue))
            .putString("lastEventTime", event.optString("postTimeIso"))
            .putInt("eventsReceivedCount", prefs(context).getInt("eventsReceivedCount", 0) + 1).commit();
        if (!saved) throw new IllegalStateException("Could not save bank alert");
        return true;
    }
    static synchronized int acknowledge(Context context, Set<String> ids) {
        JSONArray queue = pending(context), remaining = new JSONArray();
        for (int i = 0; i < queue.length(); i++) {
            JSONObject item = queue.optJSONObject(i);
            if (!ids.contains(item.optString("id"))) remaining.put(item);
        }
        Set<String> acknowledged = new java.util.HashSet<>(prefs(context).getStringSet("acknowledged", java.util.Collections.emptySet()));
        acknowledged.addAll(ids);
        if (acknowledged.size() > 20000) { java.util.Iterator<String> iterator = acknowledged.iterator(); while (acknowledged.size() > 20000 && iterator.hasNext()) { iterator.next(); iterator.remove(); } }
        if (!prefs(context).edit().putString("queue", serializeQueue(context, remaining)).putStringSet("acknowledged", acknowledged).commit()) throw new IllegalStateException("Could not acknowledge bank alerts");
        for (String id : ids) FinanceReviewNotifications.cancel(context, id);
        KotakNotificationTrackerPlugin.signalNotification();
        return remaining.length();
    }
    static synchronized void error(Context context, String message) { prefs(context).edit().putString("lastError", message).commit(); }
    static String string(Context context, String key) { return prefs(context).getString(key, null); }
    static int count(Context context, String key) { return prefs(context).getInt(key, 0); }
    static synchronized int increment(Context context, String key) {
        int value = count(context, key) + 1;
        if (!prefs(context).edit().putInt(key, value).commit()) throw new IllegalStateException("Could not save tracking status");
        return value;
    }
    static synchronized void processed(Context context, String timestamp) { prefs(context).edit().putString("lastTransactionTime", timestamp).commit(); }
    static synchronized void clear(Context context) {
        boolean enabled = enabled(context);
        if (!prefs(context).edit().clear().putBoolean("enabled", enabled).putLong("captureStart", isFinance(context) ? System.currentTimeMillis() : 0).commit()) throw new IllegalStateException("Could not clear tracking data");
    }
}

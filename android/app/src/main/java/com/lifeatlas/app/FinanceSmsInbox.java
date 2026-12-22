package com.lifeatlas.app;

import android.Manifest;
import android.content.Context;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.provider.Telephony;
import androidx.core.content.ContextCompat;

/**
 * Incremental local inbox reconciliation. Cursor is receipt time + row ID, not
 * sender time: a delayed SMS can arrive days after it was sent. Never advances
 * past an unqueued eligible row when storage is full or permission changes.
 */
final class FinanceSmsInbox {
    private static final long OVERLAP_MS = 24 * 60 * 60 * 1000L;
    private static final int BATCH = 250;
    static boolean allowed(Context c) {
        return BankNotificationStore.isFinance(c)
            && ContextCompat.checkSelfPermission(c, Manifest.permission.READ_SMS) == PackageManager.PERMISSION_GRANTED
            && ContextCompat.checkSelfPermission(c, Manifest.permission.RECEIVE_SMS) == PackageManager.PERMISSION_GRANTED;
    }
    static long messageTimestamp(long sent, long received) { return sent > 0 ? sent : received; }
    static long scanFloor(long start, long completed, long now) {
        return completed <= 0 || completed > now ? start : Math.max(start, completed - OVERLAP_MS);
    }
    static final class Result {
        int imported;
        boolean queueFull, more, completed;
    }

    static synchronized Result scan(Context c) throws Exception {
        Result result = new Result();
        if (!allowed(c) || !BankNotificationStore.enabled(c)) return result;
        final long start = BankNotificationStore.captureStart(c), now = System.currentTimeMillis();
        final long completed = BankNotificationStore.checkpoint(c, "smsScanCompleted");
        long date = BankNotificationStore.checkpoint(c, "smsScanDate"), id = BankNotificationStore.checkpoint(c, "smsScanId");
        if (date < start || date > now || completed > now) { date = scanFloor(start, completed, now); id = -1; }
        final String[] columns = { Telephony.Sms._ID, Telephony.Sms.DATE, Telephony.Sms.ADDRESS, Telephony.Sms.BODY, Telephony.Sms.DATE_SENT };
        final String selection = "(date > ? OR (date = ? AND _id > ?)) AND date <= ? AND " +
            "(UPPER(TRIM(address)) GLOB ? OR UPPER(TRIM(address)) GLOB ? OR UPPER(TRIM(address)) GLOB ? OR UPPER(TRIM(address)) GLOB ?)";
        String[] args = { Long.toString(date), Long.toString(date), Long.toString(id), Long.toString(now),
            "KOTAKB", "KOTAKB-[STGP]", "[A-Z][A-Z]-KOTAKB", "[A-Z][A-Z]-KOTAKB-[STGP]" };
        int visited = 0;
        try (Cursor cursor = c.getContentResolver().query(Telephony.Sms.Inbox.CONTENT_URI, columns, selection, args, "date ASC, _id ASC")) {
            if (cursor == null) throw new IllegalStateException("SMS inbox unavailable");
            while (cursor.moveToNext()) {
                if (visited >= BATCH) { result.more = true; break; }
                synchronized (BankNotificationStore.class) {
                    if (!allowed(c) || !BankNotificationStore.enabled(c) || start != BankNotificationStore.captureStart(c)) return result;
                    if (BankNotificationStore.pending(c).length() >= 1000) { result.queueFull = true; break; }
                    long received = cursor.getLong(1);
                    long sent = messageTimestamp(cursor.getLong(4), received);
                    if (FinanceSmsReceiver.capture(c, cursor.getString(2), cursor.getString(3), sent, false)) result.imported++;
                    date = received; id = cursor.getLong(0); visited++;
                }
            }
        }
        result.completed = !result.more && !result.queueFull;
        // A completed scan reopens a bounded overlap on next resume; an incomplete
        // scan resumes at the last durable row and does not skip the first unsaved alert.
        if (!BankNotificationStore.saveScan(c, start, result.completed ? 0 : date, result.completed ? 0 : id, result.completed ? now : completed))
            throw new IllegalStateException("Could not save SMS checkpoint");
        return result;
    }
}

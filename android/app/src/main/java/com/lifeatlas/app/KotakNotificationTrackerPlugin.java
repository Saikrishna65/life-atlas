package com.lifeatlas.app;

import android.content.ComponentName;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.provider.Telephony;
import androidx.core.content.ContextCompat;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.service.notification.NotificationListenerService;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.getcapacitor.PermissionState;
import android.Manifest;
import java.lang.ref.WeakReference;
import java.util.HashSet;
import java.util.Set;

@CapacitorPlugin(name = "KotakNotificationTracker", permissions = { @Permission(alias = "reviewNotifications", strings = { Manifest.permission.POST_NOTIFICATIONS }), @Permission(alias = "financeSms", strings = { Manifest.permission.READ_SMS, Manifest.permission.RECEIVE_SMS }) })
public class KotakNotificationTrackerPlugin extends Plugin {
    private static WeakReference<KotakNotificationTrackerPlugin> active = new WeakReference<>(null);
    @Override public void load() { active = new WeakReference<>(this); }
    @Override protected void handleOnDestroy() { if (active.get() == this) active.clear(); }
    static void signalNotification() {
        new Handler(Looper.getMainLooper()).post(() -> {
            KotakNotificationTrackerPlugin plugin = active.get();
            if (plugin != null) plugin.notifyListeners("notificationReceived", new JSObject());
        });
    }
    private boolean granted() { return NotificationManagerCompat.getEnabledListenerPackages(getContext()).contains(getContext().getPackageName()); }
    @PluginMethod public void isNotificationAccessGranted(PluginCall call) { call.resolve(new JSObject().put("granted", granted())); }
    @PluginMethod public void requestNotificationAccess(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve(new JSObject().put("opened", true));
        } catch (Exception e) { call.reject("Could not open Android notification access settings", e); }
    }
    @PluginMethod public void requestReviewNotifications(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("reviewNotifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("reviewNotifications", call, "reviewPermissionResult");
        } else reviewPermissionResult(call);
    }
    @PermissionCallback private void reviewPermissionResult(PluginCall call) {
        boolean granted = FinanceReviewNotifications.allowed(getContext());
        if (granted) FinanceReviewNotifications.restorePending(getContext());
        call.resolve(new JSObject().put("granted", granted));
    }
    private boolean financePackage() { return "com.lifeatlas.finance".equals(getContext().getPackageName()); }
    private boolean smsGranted() { return FinanceSmsInbox.allowed(getContext()); }
    @PluginMethod public void requestSmsAccess(PluginCall call) {
        if (!financePackage()) { call.resolve(new JSObject().put("granted", false)); return; }
        if (smsGranted()) smsPermissionResult(call);
        else requestPermissionForAlias("financeSms", call, "smsPermissionResult");
    }
    @PermissionCallback private void smsPermissionResult(PluginCall call) {
        call.resolve(new JSObject().put("granted", smsGranted()));
    }
    @PluginMethod public void importSmsHistory(PluginCall call) {
        if (!smsGranted() || !BankNotificationStore.enabled(getContext())) { call.reject("Enable Finance SMS capture and grant permission first."); return; }
        int days = call.getInt("days", 30);
        if (days != 30 && days != 90 && days != 180 && days != 365) { call.reject("Choose a supported date range."); return; }
        getBridge().execute(() -> {
            int imported = 0;
            boolean full = false;
            long since = System.currentTimeMillis() - days * 86400000L;
            String[] columns = { Telephony.Sms.ADDRESS, Telephony.Sms.BODY, Telephony.Sms.DATE_SENT, Telephony.Sms.DATE };
            try (Cursor cursor = getContext().getContentResolver().query(Telephony.Sms.Inbox.CONTENT_URI, columns,
                    Telephony.Sms.DATE + " >= ? AND (UPPER(TRIM(address)) GLOB ? OR UPPER(TRIM(address)) GLOB ? OR UPPER(TRIM(address)) GLOB ? OR UPPER(TRIM(address)) GLOB ?)", new String[]{Long.toString(since), "KOTAKB", "KOTAKB-[STGP]", "[A-Z][A-Z]-KOTAKB", "[A-Z][A-Z]-KOTAKB-[STGP]"}, Telephony.Sms.DATE + " ASC")) {
                if (cursor == null) { call.reject("SMS history is unavailable."); return; }
                while (cursor.moveToNext()) {
                    if (!smsGranted() || !BankNotificationStore.enabled(getContext())) break;
                    if (BankNotificationStore.pending(getContext()).length() >= 1000) { full = true; break; }
                    String sender = cursor.getString(0);
                    if (!FinanceSmsReceiver.isSupportedSender(sender)) continue;
                    long timestamp = cursor.getLong(2); if (timestamp <= 0) timestamp = cursor.getLong(3);
                    if (FinanceSmsReceiver.capture(getContext(), sender, cursor.getString(1), timestamp, false, true)) imported++;
                }
                signalNotification();
                call.resolve(new JSObject().put("imported", imported).put("queueFull", full));
            } catch (Exception ignored) { call.reject("SMS history could not be imported. Captured alerts remain queued."); }
        });
    }
    @PluginMethod public void reconcileSmsInbox(PluginCall call) {
        getBridge().execute(() -> {
            try {
                FinanceSmsInbox.Result result = FinanceSmsInbox.scan(getContext());
                if (result.imported > 0) signalNotification();
                call.resolve(new JSObject().put("imported", result.imported).put("queueFull", result.queueFull).put("more", result.more).put("completed", result.completed));
            } catch (Exception e) {
                BankNotificationStore.error(getContext(), "Missed SMS check could not finish. Open Finance to retry.");
                call.reject("Missed SMS check could not finish.");
            }
        });
    }
    @PluginMethod public void getTrackingStatus(PluginCall call) {
        try {
            JSObject status = new JSObject().put("enabled", BankNotificationStore.enabled(getContext())).put("permissionGranted", granted() || smsGranted()).put("notificationPermissionGranted", granted()).put("smsAvailable", financePackage()).put("smsGranted", smsGranted())
                .put("captureStart", BankNotificationStore.captureStart(getContext())).put("lastInboxCheck", BankNotificationStore.checkpoint(getContext(), "smsScanCompleted")).put("pendingCount", BankNotificationStore.pending(getContext()).length()).put("reviewNotificationsGranted", FinanceReviewNotifications.allowed(getContext()));
            for (String key : new String[]{"lastEventTime", "lastTransactionTime", "lastError"}) status.put(key, BankNotificationStore.string(getContext(), key) == null ? org.json.JSONObject.NULL : BankNotificationStore.string(getContext(), key));
            for (String key : new String[]{"eventsReceivedCount", "duplicatesIgnoredCount"}) status.put(key, BankNotificationStore.count(getContext(), key));
            call.resolve(status);
        } catch (Exception e) { call.reject("Could not read tracking status", e); }
    }
    @PluginMethod public void setTrackingEnabled(PluginCall call) {
        try {
            boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", false));
            BankNotificationStore.setEnabled(getContext(), enabled);
            if (enabled && granted() && Build.VERSION.SDK_INT >= 24) NotificationListenerService.requestRebind(new ComponentName(getContext(), BankNotificationListener.class));
            call.resolve(new JSObject().put("enabled", enabled));
        } catch (Exception e) { call.reject("Could not change tracking preference", e); }
    }
    @PluginMethod public void getPendingNotifications(PluginCall call) {
        try {
            JSArray items = new JSArray(BankNotificationStore.pending(getContext()).toString());
            call.resolve(new JSObject().put("notifications", items).put("count", items.length()));
        } catch (Exception e) { call.reject("Could not read bank alerts", e); }
    }
    @PluginMethod public void acknowledgeNotifications(PluginCall call) {
        try {
            JSArray ids = call.getArray("ids", new JSArray());
            Set<String> selected = new HashSet<>();
            for (int i = 0; i < ids.length(); i++) selected.add(ids.getString(i));
            int remaining = BankNotificationStore.acknowledge(getContext(), selected);
            try { FinanceAppWidgetProvider.updateAllWidgets(getContext(), null, null, null, remaining); } catch (Exception ignored) {}
            call.resolve(new JSObject().put("success", true).put("remainingCount", remaining));
        } catch (Exception e) { call.reject("Could not acknowledge bank alerts", e); }
    }
    @PluginMethod public void recordTransactionProcessed(PluginCall call) {
        BankNotificationStore.processed(getContext(), call.getString("timestamp"));
        call.resolve(new JSObject().put("success", true));
    }
    @PluginMethod public void recordDuplicateIgnored(PluginCall call) {
        try { call.resolve(new JSObject().put("success", true).put("count", BankNotificationStore.increment(getContext(), "duplicatesIgnoredCount"))); }
        catch (Exception e) { call.reject("Could not update tracking status", e); }
    }
    @PluginMethod public void updateFinanceWidget(PluginCall call) {
        try {
            String balance = call.getString("balance", "₹0.00");
            String account = call.getString("account", "Total Net Worth");
            String subtext = call.getString("subtext", "Private Local Ledger");
            Integer pending = call.getInt("pendingCount", null);
            FinanceAppWidgetProvider.updateAllWidgets(getContext(), balance, account, subtext, pending);
            call.resolve(new JSObject().put("success", true));
        } catch (Exception e) {
            call.reject("Could not update Finance widget", e);
        }
    }

    @PluginMethod public void clearTrackingData(PluginCall call) {
        try { BankNotificationStore.clear(getContext()); call.resolve(new JSObject().put("success", true)); }
        catch (Exception e) { call.reject("Could not clear bank alerts", e); }
    }
}

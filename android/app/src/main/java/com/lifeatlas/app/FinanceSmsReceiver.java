package com.lifeatlas.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.provider.Telephony;
import android.telephony.SmsMessage;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;
import org.json.JSONObject;

/** Manifest-enabled only in the independent Finance package. Never processes OTPs. */
public final class FinanceSmsReceiver extends BroadcastReceiver {
    public static final String SOURCE = "atlas.finance.sms";

    static boolean isSupportedSender(String sender) {
        return sender != null && sender.trim().matches("(?i)(?:[A-Z]{2}-)?(?:KOTAKB|HDFCBK|SBIINB|ICICIB|AXISBK)(?:-[STGP])?");
    }
    static boolean isKotakSender(String sender) {
        return sender != null && sender.trim().matches("(?i)(?:[A-Z]{2}-)?KOTAKB(?:-[STGP])?");
    }
    private static boolean acceptsFinancialBody(String sender, String body) {
        if (body == null || body.length() > 20000) return false;
        if (isKotakSender(sender)) return BankAlertFilter.accepts(BankAlertFilter.GOOGLE_MESSAGES, sender, body);
        return !java.util.regex.Pattern.compile("(?i)\\b(otp|one[ -]time password|verification code|secret code|do not share|declined|failed|pre-approved|promotion)\\b").matcher(body).find()
            && java.util.regex.Pattern.compile("(?i)\\b(debited|credited|sent|received|paid|spent|withdrawn|refund)\\b").matcher(body).find()
            && java.util.regex.Pattern.compile("(?i)(?:Rs\\.?|INR|₹)\\s*[0-9]").matcher(body).find();
    }
    static boolean capture(Context context, String sender, String body, long timestamp, boolean notify) throws Exception {
        if (!BankNotificationStore.enabled(context) || timestamp <= 0 || !isSupportedSender(sender)
            || !acceptsFinancialBody(sender, body)) return false;
        // Identical receiver and history events share the same source identity.
        byte[] hash = MessageDigest.getInstance("SHA-256").digest((sender.toUpperCase(Locale.ROOT) + "\n" + body + "\n" + timestamp).getBytes(StandardCharsets.UTF_8));
        StringBuilder id = new StringBuilder("gmsg_");
        for (byte b : hash) id.append(String.format(Locale.US, "%02x", b & 255));
        SimpleDateFormat iso = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
        iso.setTimeZone(TimeZone.getTimeZone("UTC"));
        JSONObject event = new JSONObject().put("id", id.toString()).put("packageName", SOURCE)
            .put("sender", sender).put("title", sender).put("text", body).put("postTime", timestamp)
            .put("postTimeIso", iso.format(new Date(timestamp)));
        if (!BankNotificationStore.enqueue(context, event)) return false;
        if (notify) FinanceReviewNotifications.show(context, event);
        return true;
    }
    @Override public void onReceive(Context context, Intent intent) {
        if (!Telephony.Sms.Intents.SMS_RECEIVED_ACTION.equals(intent.getAction()) || !BankNotificationStore.enabled(context)) return;
        try {
            SmsMessage[] parts = Telephony.Sms.Intents.getMessagesFromIntent(intent);
            if (parts == null || parts.length == 0 || parts[0] == null) return;
            String sender = parts[0].getOriginatingAddress();
            if (!isSupportedSender(sender)) return;
            StringBuilder body = new StringBuilder();
            for (SmsMessage part : parts) {
                if (part == null || !sender.equalsIgnoreCase(part.getOriginatingAddress()) || part.getMessageBody() == null) return;
                body.append(part.getMessageBody());
                if (body.length() > 20000) return;
            }
            if (capture(context, sender, body.toString(), parts[0].getTimestampMillis(), true))
                KotakNotificationTrackerPlugin.signalNotification();
        } catch (Exception ignored) {
            BankNotificationStore.error(context, "Could not capture a bank SMS. Import recent history to recover it.");
        }
    }
}

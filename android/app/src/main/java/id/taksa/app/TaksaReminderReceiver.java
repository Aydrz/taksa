package id.taksa.app;

import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import androidx.core.app.NotificationCompat;
import java.text.NumberFormat;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Local BroadcastReceiver handling daily no-entry reminders, H-1 bill due reminders,
 * and alarm restoration after device reboot (100% offline, zero push server).
 */
public class TaksaReminderReceiver extends BroadcastReceiver {

    static final String ACTION_DAILY_REMINDER = "id.taksa.app.ACTION_DAILY_REMINDER";
    static final String ACTION_BILL_H1_REMINDER = "id.taksa.app.ACTION_BILL_H1_REMINDER";
    private static final int NOTIF_ID_DAILY = 7201;
    private static final int NOTIF_ID_BILL_H1 = 7202;

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) return;
        String action = intent.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(action)) {
            TaksaDevicePlugin.rescheduleAlarmsFromPrefs(context);
            return;
        }
        if (!TaksaDevicePlugin.hasNotificationPermission(context)) {
            return;
        }

        TaksaDevicePlugin.ensureNotificationChannel(context);
        SharedPreferences prefs = context.getSharedPreferences(
            TaksaDevicePlugin.PREFS_NAME,
            Context.MODE_PRIVATE
        );

        if (ACTION_DAILY_REMINDER.equals(action)) {
            if (!prefs.getBoolean(TaksaDevicePlugin.KEY_DAILY_ENABLED, false)) return;
            String today = formatDateOffset(0);
            String lastTxDate = prefs.getString(TaksaDevicePlugin.KEY_LAST_TX_DATE, "");
            if (today.equals(lastTxDate)) {
                return;
            }
            postNotification(
                context,
                NOTIF_ID_DAILY,
                "Belum ada catatan hari ini",
                "Catat cepat pengeluaran atau pemasukan hari ini di Taksa.",
                "taksa://action/quick-chat"
            );
        } else if (ACTION_BILL_H1_REMINDER.equals(action)) {
            if (!prefs.getBoolean(TaksaDevicePlugin.KEY_BILL_H1_ENABLED, true)) return;
            String tomorrow = formatDateOffset(1);
            String rawBills = prefs.getString(TaksaDevicePlugin.KEY_UPCOMING_BILLS, "[]");
            try {
                JSONArray arr = new JSONArray(rawBills);
                int count = 0;
                long totalAmt = 0L;
                String firstTitle = "";
                for (int i = 0; i < arr.length(); i++) {
                    JSONObject obj = arr.optJSONObject(i);
                    if (obj == null) continue;
                    if (tomorrow.equals(obj.optString("dueDate", ""))) {
                        count += 1;
                        totalAmt += obj.optLong("amount", 0L);
                        if (firstTitle.isEmpty()) {
                            firstTitle = obj.optString("title", "Tagihan rutin");
                        }
                    }
                }
                if (count > 0) {
                    NumberFormat nf = NumberFormat.getIntegerInstance(new Locale("id", "ID"));
                    String amtText = "Rp " + nf.format(totalAmt);
                    String body = count == 1
                        ? firstTitle + " (" + amtText + ") jatuh tempo besok."
                        : firstTitle + " dan " + (count - 1) + " tagihan lain (" + amtText + ") jatuh tempo besok.";
                    postNotification(
                        context,
                        NOTIF_ID_BILL_H1,
                        "Pengingat Tagihan H-1",
                        body,
                        null
                    );
                }
            } catch (JSONException ignored) {
                // Ignore malformed cached JSON.
            }
        }
    }

    private static String formatDateOffset(int dayOffset) {
        Calendar cal = Calendar.getInstance();
        cal.add(Calendar.DAY_OF_YEAR, dayOffset);
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(cal.getTime());
    }

    private static void postNotification(
        Context context,
        int notifId,
        String title,
        String body,
        String deepLinkUri
    ) {
        Intent openIntent = new Intent(context, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        if (deepLinkUri != null) {
            openIntent.setAction(Intent.ACTION_VIEW);
            openIntent.setData(Uri.parse(deepLinkUri));
        }
        PendingIntent contentPi = PendingIntent.getActivity(
            context,
            notifId,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        NotificationCompat.Builder builder = new NotificationCompat.Builder(
            context,
            TaksaDevicePlugin.CHANNEL_ID
        )
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title)
            .setContentText(body)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .setAutoCancel(true)
            .setContentIntent(contentPi);

        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            nm.notify(notifId, builder.build());
        }
    }
}

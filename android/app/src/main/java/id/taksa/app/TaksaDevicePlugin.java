package id.taksa.app;

import android.Manifest;
import android.app.Activity;
import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.speech.RecognizerIntent;
import androidx.activity.result.ActivityResult;
import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.lang.ref.WeakReference;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.concurrent.Executor;

/**
 * Native Android device capabilities for Taksa (100% local, zero cloud push):
 * - BiometricPrompt fingerprint / face unlock
 * - Daily & H-1 local bill reminders via AlarmManager
 * - Android RecognizerIntent Indonesian speech-to-text fallback
 * - Android Home Screen App Shortcuts handoff
 */
@CapacitorPlugin(name = "TaksaDevice")
public class TaksaDevicePlugin extends Plugin {

    static final String PREFS_NAME = "taksa_device_prefs";
    static final String KEY_DAILY_ENABLED = "daily_enabled";
    static final String KEY_DAILY_TIME = "daily_time";
    static final String KEY_BILL_H1_ENABLED = "bill_h1_enabled";
    static final String KEY_LAST_TX_DATE = "last_tx_date";
    static final String KEY_UPCOMING_BILLS = "upcoming_bills_json";
    static final String KEY_PENDING_SHORTCUT = "pending_shortcut_action";
    static final String CHANNEL_ID = "taksa_reminders";
    private static final int REQ_POST_NOTIFICATIONS = 4092;
    private static final int REQ_ALARM_DAILY = 4101;
    private static final int REQ_ALARM_BILL_H1 = 4102;
    private static final String EVENT_SHORTCUT = "shortcutActionReceived";

    private static volatile WeakReference<TaksaDevicePlugin> activeInstance = new WeakReference<>(null);

    @Override
    public void load() {
        super.load();
        activeInstance = new WeakReference<>(this);
        ensureNotificationChannel(getContext());
    }

    @Override
    protected void handleOnDestroy() {
        TaksaDevicePlugin current = activeInstance.get();
        if (current == this) {
            activeInstance = new WeakReference<>(null);
        }
        super.handleOnDestroy();
    }

    static void ensureNotificationChannel(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = context.getSystemService(NotificationManager.class);
        if (nm == null) return;
        NotificationChannel channel = new NotificationChannel(
            CHANNEL_ID,
            "Pengingat Lokal Taksa",
            NotificationManager.IMPORTANCE_DEFAULT
        );
        channel.setDescription("Pengingat catat harian dan tagihan jatuh tempo H-1 di perangkat.");
        nm.createNotificationChannel(channel);
    }

    static boolean hasNotificationPermission(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            return true;
        }
        return ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS)
            == PackageManager.PERMISSION_GRANTED;
    }

    static void recordShortcutAction(Context context, String action) {
        if (action == null || action.trim().isEmpty()) return;
        String cleaned = action.trim();
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putString(KEY_PENDING_SHORTCUT, cleaned).apply();

        TaksaDevicePlugin plugin = activeInstance.get();
        if (plugin != null) {
            JSObject payload = new JSObject();
            payload.put("action", cleaned);
            plugin.notifyListeners(EVENT_SHORTCUT, payload, false);
        }
    }

    static void rescheduleAlarmsFromPrefs(Context context) {
        ensureNotificationChannel(context);
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        boolean dailyEnabled = prefs.getBoolean(KEY_DAILY_ENABLED, false);
        String dailyTime = prefs.getString(KEY_DAILY_TIME, "21:00");
        boolean billH1Enabled = prefs.getBoolean(KEY_BILL_H1_ENABLED, true);

        AlarmManager alarmManager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarmManager == null) return;

        // 1. Daily check-in reminder
        Intent dailyIntent = new Intent(context, TaksaReminderReceiver.class);
        dailyIntent.setAction(TaksaReminderReceiver.ACTION_DAILY_REMINDER);
        PendingIntent dailyPi = PendingIntent.getBroadcast(
            context,
            REQ_ALARM_DAILY,
            dailyIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        alarmManager.cancel(dailyPi);

        if (dailyEnabled) {
            int hour = 21;
            int minute = 0;
            if (dailyTime != null && dailyTime.contains(":")) {
                String[] parts = dailyTime.split(":");
                try {
                    hour = Math.max(0, Math.min(23, Integer.parseInt(parts[0].trim())));
                    minute = Math.max(0, Math.min(59, Integer.parseInt(parts[1].trim())));
                } catch (NumberFormatException ignored) {
                    hour = 21;
                    minute = 0;
                }
            }
            long triggerMs = computeNextTriggerMs(hour, minute);
            alarmManager.setInexactRepeating(
                AlarmManager.RTC_WAKEUP,
                triggerMs,
                AlarmManager.INTERVAL_DAY,
                dailyPi
            );
        }

        // 2. Morning H-1 bill reminder check at 09:00 local time
        Intent billIntent = new Intent(context, TaksaReminderReceiver.class);
        billIntent.setAction(TaksaReminderReceiver.ACTION_BILL_H1_REMINDER);
        PendingIntent billPi = PendingIntent.getBroadcast(
            context,
            REQ_ALARM_BILL_H1,
            billIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        alarmManager.cancel(billPi);

        if (billH1Enabled) {
            long billTriggerMs = computeNextTriggerMs(9, 0);
            alarmManager.setInexactRepeating(
                AlarmManager.RTC_WAKEUP,
                billTriggerMs,
                AlarmManager.INTERVAL_DAY,
                billPi
            );
        }
    }

    private static long computeNextTriggerMs(int hour, int minute) {
        Calendar cal = Calendar.getInstance();
        cal.set(Calendar.HOUR_OF_DAY, hour);
        cal.set(Calendar.MINUTE, minute);
        cal.set(Calendar.SECOND, 0);
        cal.set(Calendar.MILLISECOND, 0);
        if (cal.getTimeInMillis() <= System.currentTimeMillis() + 5_000L) {
            cal.add(Calendar.DAY_OF_YEAR, 1);
        }
        return cal.getTimeInMillis();
    }

    @PluginMethod
    public void getBiometricStatus(PluginCall call) {
        int authenticators =
            BiometricManager.Authenticators.BIOMETRIC_STRONG
                | BiometricManager.Authenticators.BIOMETRIC_WEAK;
        int canAuth = BiometricManager.from(getContext()).canAuthenticate(authenticators);
        boolean available = canAuth == BiometricManager.BIOMETRIC_SUCCESS;
        String label;
        if (available) {
            label = "Sidik Jari / Wajah siap digunakan";
        } else if (canAuth == BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED) {
            label = "Belum ada sidik jari atau wajah terdaftar di pengaturan HP";
        } else {
            label = "Perangkat tidak mendukung autentikasi biometrik";
        }
        JSObject res = new JSObject();
        res.put("available", available);
        res.put("label", label);
        call.resolve(res);
    }

    @PluginMethod
    public void authenticateBiometric(PluginCall call) {
        AppCompatActivity activity = getActivity();
        if (activity == null) {
            JSObject res = new JSObject();
            res.put("authenticated", false);
            res.put("error", "Layar aplikasi tidak aktif.");
            call.resolve(res);
            return;
        }
        String title = call.getString("title", "Buka Kunci Taksa");
        String subtitle = call.getString("subtitle", "Verifikasi sidik jari atau wajah");

        activity.runOnUiThread(() -> {
            Executor executor = ContextCompat.getMainExecutor(activity);
            BiometricPrompt prompt = new BiometricPrompt(
                activity,
                executor,
                new BiometricPrompt.AuthenticationCallback() {
                    @Override
                    public void onAuthenticationSucceeded(@NonNull BiometricPrompt.AuthenticationResult result) {
                        JSObject res = new JSObject();
                        res.put("authenticated", true);
                        call.resolve(res);
                    }

                    @Override
                    public void onAuthenticationError(int errorCode, @NonNull CharSequence errString) {
                        JSObject res = new JSObject();
                        res.put("authenticated", false);
                        if (errorCode != BiometricPrompt.ERROR_NEGATIVE_BUTTON
                            && errorCode != BiometricPrompt.ERROR_USER_CANCELED
                            && errorCode != BiometricPrompt.ERROR_CANCELED) {
                            res.put("error", errString.toString());
                        }
                        call.resolve(res);
                    }

                    @Override
                    public void onAuthenticationFailed() {
                        // Allow the system dialog to let the user retry cleanly.
                    }
                }
            );

            BiometricPrompt.PromptInfo info = new BiometricPrompt.PromptInfo.Builder()
                .setTitle(title != null ? title : "Buka Kunci Taksa")
                .setSubtitle(subtitle != null ? subtitle : "Verifikasi identitas")
                .setNegativeButtonText("Pakai PIN 6 Digit")
                .setAllowedAuthenticators(
                    BiometricManager.Authenticators.BIOMETRIC_STRONG
                        | BiometricManager.Authenticators.BIOMETRIC_WEAK
                )
                .build();

            prompt.authenticate(info);
        });
    }

    @PluginMethod
    public void requestNotificationPermission(PluginCall call) {
        Context ctx = getContext();
        if (hasNotificationPermission(ctx)) {
            JSObject res = new JSObject();
            res.put("granted", true);
            call.resolve(res);
            return;
        }
        AppCompatActivity activity = getActivity();
        if (activity != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            ActivityCompat.requestPermissions(
                activity,
                new String[] { Manifest.permission.POST_NOTIFICATIONS },
                REQ_POST_NOTIFICATIONS
            );
        }
        JSObject res = new JSObject();
        res.put("granted", hasNotificationPermission(ctx));
        call.resolve(res);
    }

    @PluginMethod
    public void scheduleLocalReminders(PluginCall call) {
        Context ctx = getContext();
        boolean dailyEnabled = Boolean.TRUE.equals(call.getBoolean("dailyEnabled", false));
        String dailyTime = call.getString("dailyTime", "21:00");
        boolean billH1Enabled = Boolean.TRUE.equals(call.getBoolean("billH1Enabled", true));
        String lastTxDate = call.getString("lastTxDate", "");
        JSArray upcomingBills = call.getArray("upcomingBills");

        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit()
            .putBoolean(KEY_DAILY_ENABLED, dailyEnabled)
            .putString(KEY_DAILY_TIME, dailyTime != null ? dailyTime : "21:00")
            .putBoolean(KEY_BILL_H1_ENABLED, billH1Enabled)
            .putString(KEY_LAST_TX_DATE, lastTxDate != null ? lastTxDate : "")
            .putString(KEY_UPCOMING_BILLS, upcomingBills != null ? upcomingBills.toString() : "[]")
            .apply();

        rescheduleAlarmsFromPrefs(ctx);

        JSObject res = new JSObject();
        res.put("scheduled", dailyEnabled || billH1Enabled);
        res.put("permissionGranted", hasNotificationPermission(ctx));
        call.resolve(res);
    }

    @PluginMethod
    public void startSpeechInput(PluginCall call) {
        String prompt = call.getString("prompt", "Ucapkan catatan transaksi");
        String language = call.getString("language", "id-ID");

        Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, language);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, language);
        intent.putExtra(RecognizerIntent.EXTRA_PROMPT, prompt);

        try {
            startActivityForResult(call, intent, "onSpeechResult");
        } catch (Exception ex) {
            call.reject("Layanan suara Android tidak tersedia di perangkat ini.");
        }
    }

    @ActivityCallback
    private void onSpeechResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        String transcript = "";
        if (result != null && result.getResultCode() == Activity.RESULT_OK && result.getData() != null) {
            ArrayList<String> matches = result.getData().getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
            if (matches != null && !matches.isEmpty() && matches.get(0) != null) {
                transcript = matches.get(0).trim();
            }
        }
        JSObject res = new JSObject();
        res.put("transcript", transcript);
        call.resolve(res);
    }

    @PluginMethod
    public void drainPendingShortcutAction(PluginCall call) {
        SharedPreferences prefs = getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String action = prefs.getString(KEY_PENDING_SHORTCUT, null);
        if (action != null) {
            prefs.edit().remove(KEY_PENDING_SHORTCUT).apply();
        }
        JSObject res = new JSObject();
        res.put("action", action);
        call.resolve(res);
    }
}

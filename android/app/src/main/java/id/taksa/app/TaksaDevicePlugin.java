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
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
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
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.lang.ref.WeakReference;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.concurrent.Executor;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Native Android device capabilities for Taksa (100% local, zero cloud push):
 * - BiometricPrompt fingerprint / face unlock
 * - Daily & H-1 local bill reminders via AlarmManager
 * - Native RECORD_AUDIO runtime permission popup + RecognizerIntent / SpeechRecognizer voice input
 * - Android Home Screen App Shortcuts & AppWidget synchronization / pinning
 */
@CapacitorPlugin(
    name = "TaksaDevice",
    permissions = {
        @Permission(alias = "microphone", strings = { Manifest.permission.RECORD_AUDIO })
    }
)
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
    private static final String EVENT_SPEECH_INTERIM = "speechInterim";

    private static volatile WeakReference<TaksaDevicePlugin> activeInstance = new WeakReference<>(null);
    private SpeechRecognizer activeSpeechRecognizer = null;
    private PluginCall activeSpeechCall = null;

    @Override
    public void load() {
        super.load();
        activeInstance = new WeakReference<>(this);
        ensureNotificationChannel(getContext());
    }

    @Override
    protected void handleOnDestroy() {
        cleanupDirectSpeechRecognizer();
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

    private boolean hasMicrophonePermission() {
        return ContextCompat.checkSelfPermission(getContext(), Manifest.permission.RECORD_AUDIO)
            == PackageManager.PERMISSION_GRANTED;
    }

    static void recordShortcutAction(Context context, String action) {
        if (action == null || action.trim().isEmpty()) return;
        String cleaned = action.trim();
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);

        TaksaDevicePlugin plugin = activeInstance.get();
        if (plugin != null && plugin.hasListeners(EVENT_SHORTCUT)) {
            prefs.edit().remove(KEY_PENDING_SHORTCUT).apply();
            JSObject payload = new JSObject();
            payload.put("action", cleaned);
            plugin.notifyListeners(EVENT_SHORTCUT, payload, false);
            return;
        }

        prefs.edit().putString(KEY_PENDING_SHORTCUT, cleaned).apply();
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
        AppCompatActivity activity = getActivity();
        if (activity == null) {
            JSObject res = new JSObject();
            res.put("transcript", "");
            res.put("status", "error");
            res.put("message", "Layar aplikasi tidak aktif.");
            call.resolve(res);
            return;
        }
        activity.runOnUiThread(() -> {
            if (!hasMicrophonePermission()) {
                requestPermissionForAlias("microphone", call, "onMicrophonePermissionResult");
                return;
            }
            launchSpeechRecognition(call);
        });
    }

    @PermissionCallback
    private void onMicrophonePermissionResult(PluginCall call) {
        if (call == null) return;
        if (!hasMicrophonePermission()) {
            AppCompatActivity activity = getActivity();
            boolean canAskAgain =
                activity != null
                    && ActivityCompat.shouldShowRequestPermissionRationale(
                        activity,
                        Manifest.permission.RECORD_AUDIO
                    );
            JSObject res = new JSObject();
            res.put("transcript", "");
            res.put("status", "permission-denied");
            res.put("permanentlyDenied", !canAskAgain);
            res.put(
                "message",
                canAskAgain
                    ? "Izin mikrofon belum diberikan. Ketuk Suara lalu pilih Izinkan pada dialog Android."
                    : "Izin mikrofon ditolak permanen. Aktifkan izin Mikrofon di Pengaturan Aplikasi Taksa."
            );
            call.resolve(res);
            return;
        }
        launchSpeechRecognition(call);
    }

    private void launchSpeechRecognition(PluginCall call) {
        String prompt = call.getString("prompt", "Ucapkan catatan transaksi");
        String language = call.getString("language", "id-ID");

        Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, language);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, language);
        intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3);
        intent.putExtra(RecognizerIntent.EXTRA_PROMPT, prompt);

        PackageManager pm = getContext().getPackageManager();
        AppCompatActivity activity = getActivity();
        if (pm != null && activity != null && intent.resolveActivity(pm) != null) {
            activity.runOnUiThread(() -> {
                try {
                    startActivityForResult(call, intent, "onSpeechResult");
                } catch (Exception ignored) {
                    startDirectSpeechRecognizer(call, language);
                }
            });
            return;
        }

        startDirectSpeechRecognizer(call, language);
    }

    private void startDirectSpeechRecognizer(PluginCall call, String language) {
        AppCompatActivity activity = getActivity();
        Context ctx = getContext();
        if (activity == null || !SpeechRecognizer.isRecognitionAvailable(ctx)) {
            JSObject res = new JSObject();
            res.put("transcript", "");
            res.put("status", "unavailable");
            res.put(
                "message",
                "Layanan pengenal suara Android (Google Speech Services) belum aktif di perangkat ini."
            );
            call.resolve(res);
            return;
        }

        activity.runOnUiThread(() -> {
            cleanupDirectSpeechRecognizer();
            AtomicBoolean settled = new AtomicBoolean(false);
            activeSpeechCall = call;
            SpeechRecognizer recognizer = SpeechRecognizer.createSpeechRecognizer(ctx);
            activeSpeechRecognizer = recognizer;

            recognizer.setRecognitionListener(new RecognitionListener() {
                @Override public void onReadyForSpeech(Bundle params) {}
                @Override public void onBeginningOfSpeech() {}
                @Override public void onRmsChanged(float rmsdB) {}
                @Override public void onBufferReceived(byte[] buffer) {}
                @Override public void onEndOfSpeech() {}
                @Override public void onEvent(int eventType, Bundle params) {}

                @Override
                public void onPartialResults(Bundle partialResults) {
                    if (settled.get() || partialResults == null) return;
                    ArrayList<String> list = partialResults.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                    if (list != null && !list.isEmpty() && list.get(0) != null) {
                        JSObject payload = new JSObject();
                        payload.put("transcript", list.get(0).trim());
                        notifyListeners(EVENT_SPEECH_INTERIM, payload, false);
                    }
                }

                @Override
                public void onResults(Bundle results) {
                    if (!settled.compareAndSet(false, true)) return;
                    String transcript = "";
                    if (results != null) {
                        ArrayList<String> list = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                        if (list != null && !list.isEmpty() && list.get(0) != null) {
                            transcript = list.get(0).trim();
                        }
                    }
                    cleanupDirectSpeechRecognizer();
                    JSObject res = new JSObject();
                    res.put("transcript", transcript);
                    res.put("status", transcript.isEmpty() ? "no-speech" : "ok");
                    if (transcript.isEmpty()) {
                        res.put("message", "Suara belum terdengar. Coba ucapkan lebih dekat ke mikrofon.");
                    }
                    call.resolve(res);
                }

                @Override
                public void onError(int error) {
                    if (!settled.compareAndSet(false, true)) return;
                    cleanupDirectSpeechRecognizer();
                    JSObject res = new JSObject();
                    res.put("transcript", "");
                    if (error == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) {
                        res.put("status", "permission-denied");
                        res.put("message", "Izin mikrofon belum aktif untuk Taksa.");
                    } else if (error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT) {
                        res.put("status", "no-speech");
                        res.put("message", "Suara belum tertangkap. Coba ucapkan lebih jelas ke mikrofon.");
                    } else if (error == SpeechRecognizer.ERROR_NETWORK || error == SpeechRecognizer.ERROR_NETWORK_TIMEOUT) {
                        res.put("status", "error");
                        res.put("message", "Pengenal suara butuh koneksi atau paket bahasa Indonesia offline di HP.");
                    } else if (error == SpeechRecognizer.ERROR_CLIENT) {
                        res.put("status", "cancelled");
                    } else {
                        res.put("status", "error");
                        res.put("message", "Gagal merekam suara di perangkat ini. Coba lagi sebentar.");
                    }
                    call.resolve(res);
                }
            });

            Intent listenIntent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            listenIntent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            listenIntent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, language);
            listenIntent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, language);
            listenIntent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
            listenIntent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3);
            listenIntent.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, ctx.getPackageName());

            try {
                recognizer.startListening(listenIntent);
            } catch (Exception ex) {
                if (settled.compareAndSet(false, true)) {
                    cleanupDirectSpeechRecognizer();
                    JSObject res = new JSObject();
                    res.put("transcript", "");
                    res.put("status", "error");
                    res.put("message", "Gagal memulai mikrofon Android: " + ex.getMessage());
                    call.resolve(res);
                }
            }
        });
    }

    private void cleanupDirectSpeechRecognizer() {
        SpeechRecognizer sr = activeSpeechRecognizer;
        activeSpeechRecognizer = null;
        activeSpeechCall = null;
        if (sr != null) {
            try {
                sr.cancel();
                sr.destroy();
            } catch (Exception ignored) {
                // Ignore teardown exceptions.
            }
        }
    }

    @PluginMethod
    public void stopSpeechInput(PluginCall call) {
        AppCompatActivity activity = getActivity();
        PluginCall pendingCall = activeSpeechCall;
        if (activity != null) {
            activity.runOnUiThread(() -> {
                cleanupDirectSpeechRecognizer();
                if (pendingCall != null) {
                    JSObject cancelled = new JSObject();
                    cancelled.put("transcript", "");
                    cancelled.put("status", "cancelled");
                    pendingCall.resolve(cancelled);
                }
            });
        } else {
            cleanupDirectSpeechRecognizer();
        }
        JSObject res = new JSObject();
        res.put("stopped", true);
        call.resolve(res);
    }

    @ActivityCallback
    private void onSpeechResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result == null || result.getResultCode() == Activity.RESULT_CANCELED) {
            JSObject res = new JSObject();
            res.put("transcript", "");
            res.put("status", "cancelled");
            call.resolve(res);
            return;
        }
        String transcript = "";
        if (result.getResultCode() == Activity.RESULT_OK && result.getData() != null) {
            ArrayList<String> matches = result.getData().getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
            if (matches != null && !matches.isEmpty() && matches.get(0) != null) {
                transcript = matches.get(0).trim();
            }
        }
        JSObject res = new JSObject();
        res.put("transcript", transcript);
        res.put("status", transcript.isEmpty() ? "no-speech" : "ok");
        if (transcript.isEmpty()) {
            res.put("message", "Suara belum tertangkap. Coba ucapkan lebih jelas ke mikrofon.");
        }
        call.resolve(res);
    }

    @PluginMethod
    public void openAppSettings(PluginCall call) {
        Context ctx = getContext();
        try {
            Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            intent.setData(Uri.fromParts("package", ctx.getPackageName(), null));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);
            JSObject res = new JSObject();
            res.put("opened", true);
            call.resolve(res);
        } catch (Exception ex) {
            JSObject res = new JSObject();
            res.put("opened", false);
            call.resolve(res);
        }
    }

    @PluginMethod
    public void updateWidgetData(PluginCall call) {
        String bookName = call.getString("bookName", "Buku Pribadi");
        String cycleLabel = call.getString("cycleLabel", "Bulan ini");
        String balanceText = call.getString("balanceText", "Rp 0");
        String maskedBalanceText = call.getString("maskedBalanceText", "Rp \u2022\u2022\u2022\u2022\u2022\u2022");
        String incomeText = call.getString("incomeText", "Rp 0");
        String expenseText = call.getString("expenseText", "Rp 0");
        String dailySafeText = call.getString("dailySafeText", "");
        boolean privacyMasked = Boolean.TRUE.equals(call.getBoolean("privacyMasked", false));

        TaksaWidgetStore.saveSnapshot(
            getContext(),
            bookName,
            cycleLabel,
            balanceText,
            maskedBalanceText,
            incomeText,
            expenseText,
            dailySafeText,
            privacyMasked
        );

        JSObject res = new JSObject();
        res.put("updated", true);
        call.resolve(res);
    }

    @PluginMethod
    public void getWidgetPinSupport(PluginCall call) {
        JSObject res = new JSObject();
        res.put("supported", TaksaWidgetStore.isPinWidgetSupported(getContext()));
        call.resolve(res);
    }

    @PluginMethod
    public void requestPinWidget(PluginCall call) {
        String kind = call.getString("kind", "summary");
        boolean requested = TaksaWidgetStore.requestPinWidget(getContext(), kind);
        JSObject res = new JSObject();
        res.put("requested", requested);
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

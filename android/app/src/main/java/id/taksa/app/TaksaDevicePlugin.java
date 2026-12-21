package id.taksa.app;

import android.Manifest;
import android.app.Activity;
import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.UriPermission;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.DocumentsContract;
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
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.lang.ref.WeakReference;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.Executor;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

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
    static final String KEY_AUTOBACKUP_TREE_URI = "autobackup_tree_uri";
    static final String KEY_AUTOBACKUP_FOLDER_LABEL = "autobackup_folder_label";
    static final String CHANNEL_ID = "taksa_reminders";
    private static final String AUTOBACKUP_LATEST_NAME = "taksa-autobackup-latest.json";
    private static final Pattern AUTOBACKUP_DAILY_PATTERN = Pattern.compile(
        "^taksa-autobackup-(\\d{4}-\\d{2}-\\d{2})\\.json$",
        Pattern.CASE_INSENSITIVE
    );
    private static final int MAX_BACKUP_READ_BYTES = 15 * 1024 * 1024;
    private static final int REQ_POST_NOTIFICATIONS = 4092;
    private static final int REQ_ALARM_DAILY = 4101;
    private static final int REQ_ALARM_BILL_H1 = 4102;
    private static final String EVENT_SHORTCUT = "shortcutActionReceived";
    private static final String EVENT_SPEECH_INTERIM = "speechInterim";
    private static final Pattern AMOUNT_HINT_PATTERN = Pattern.compile(
        "(?:\\d{3,}|\\d+(?:[.,]\\d+)?\\s*(?:rb|ribu|jt|juta|k)\\b|\\b(?:ribu|seribu|rb|juta|sejuta|jt|ratus|seratus)\\b)",
        Pattern.CASE_INSENSITIVE
    );

    private static volatile WeakReference<TaksaDevicePlugin> activeInstance = new WeakReference<>(null);
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final ExecutorService backupExecutor = Executors.newSingleThreadExecutor();
    private SpeechRecognizer activeSpeechRecognizer = null;
    private PluginCall activeSpeechCall = null;
    private boolean manualSpeechActive = false;
    private boolean manualSpeechStopping = false;
    private boolean recognizerCurrentlyListening = false;
    private String activeSpeechLanguage = "id-ID";
    private final StringBuilder accumulatedSpeech = new StringBuilder();
    private String latestPartialSpeech = "";
    private int consecutiveHardSpeechErrors = 0;
    private Runnable pendingSpeechRestart = null;
    private Runnable pendingSpeechStopFlush = null;

    @Override
    public void load() {
        super.load();
        activeInstance = new WeakReference<>(this);
        ensureNotificationChannel(getContext());
    }

    @Override
    protected void handleOnDestroy() {
        finishSpeechSession(true, null, null);
        backupExecutor.shutdown();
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
        Context ctx = getContext();

        // Prioritize in-app continuous SpeechRecognizer so the user controls Stop manually
        // without Google's modal dialog auto-closing on brief speech pauses.
        if (ctx != null && SpeechRecognizer.isRecognitionAvailable(ctx)) {
            startDirectSpeechRecognizer(call, language);
            return;
        }

        Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, language);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, language);
        intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3);
        intent.putExtra(RecognizerIntent.EXTRA_PROMPT, prompt);

        PackageManager pm = ctx != null ? ctx.getPackageManager() : null;
        AppCompatActivity activity = getActivity();
        if (pm != null && activity != null && intent.resolveActivity(pm) != null) {
            activity.runOnUiThread(() -> {
                try {
                    startActivityForResult(call, intent, "onSpeechResult");
                } catch (Exception ignored) {
                    JSObject res = new JSObject();
                    res.put("transcript", "");
                    res.put("status", "unavailable");
                    res.put(
                        "message",
                        "Layanan pengenal suara Android (Google Speech Services) belum aktif di perangkat ini."
                    );
                    call.resolve(res);
                }
            });
            return;
        }

        JSObject res = new JSObject();
        res.put("transcript", "");
        res.put("status", "unavailable");
        res.put(
            "message",
            "Layanan pengenal suara Android (Google Speech Services) belum aktif di perangkat ini."
        );
        call.resolve(res);
    }

    private Intent buildDirectListenIntent(Context ctx, String language) {
        Intent listenIntent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        listenIntent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        listenIntent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, language);
        listenIntent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, language);
        listenIntent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
        listenIntent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3);
        listenIntent.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, ctx.getPackageName());
        listenIntent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 4000L);
        listenIntent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 3500L);
        listenIntent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_MINIMUM_LENGTH_MILLIS, 15000L);
        return listenIntent;
    }

    private static String combineSpeechSegments(String existing, String addition) {
        String left = existing == null ? "" : existing.trim();
        String right = addition == null ? "" : addition.trim();
        if (left.isEmpty()) return right;
        if (right.isEmpty()) return left;

        int lastComma = left.lastIndexOf(',');
        String tailChunk = lastComma >= 0 ? left.substring(lastComma + 1).trim() : left;
        boolean bothHaveAmount =
            AMOUNT_HINT_PATTERN.matcher(tailChunk).find()
                && AMOUNT_HINT_PATTERN.matcher(right).find();
        String rightLower = right.toLowerCase(Locale.ROOT);
        boolean startsWithJoiner =
            rightLower.startsWith("terus ")
                || rightLower.startsWith("lalu ")
                || rightLower.startsWith("kemudian ")
                || rightLower.startsWith("sama ")
                || rightLower.startsWith(",");
        if (bothHaveAmount && !startsWithJoiner) {
            return left + ", " + right;
        }
        return left + " " + right;
    }

    private void appendAccumulatedSegment(String segment) {
        String combined = combineSpeechSegments(accumulatedSpeech.toString(), segment);
        accumulatedSpeech.setLength(0);
        accumulatedSpeech.append(combined);
    }

    private void emitInterimTranscript(String transcript) {
        if (transcript == null || transcript.trim().isEmpty()) return;
        JSObject payload = new JSObject();
        payload.put("transcript", transcript.trim());
        notifyListeners(EVENT_SPEECH_INTERIM, payload, false);
    }

    private void cancelPendingSpeechRunnables() {
        if (pendingSpeechRestart != null) {
            mainHandler.removeCallbacks(pendingSpeechRestart);
            pendingSpeechRestart = null;
        }
        if (pendingSpeechStopFlush != null) {
            mainHandler.removeCallbacks(pendingSpeechStopFlush);
            pendingSpeechStopFlush = null;
        }
    }

    private void destroyRecognizerOnly() {
        recognizerCurrentlyListening = false;
        SpeechRecognizer sr = activeSpeechRecognizer;
        activeSpeechRecognizer = null;
        if (sr != null) {
            try {
                sr.cancel();
                sr.destroy();
            } catch (Exception ignored) {
                // Ignore teardown exceptions.
            }
        }
    }

    private void finishSpeechSession(boolean cancelled, String forcedErrorStatus, String forcedErrorMessage) {
        cancelPendingSpeechRunnables();
        String finalTranscript = combineSpeechSegments(accumulatedSpeech.toString(), latestPartialSpeech);
        PluginCall pendingCall = activeSpeechCall;
        activeSpeechCall = null;
        manualSpeechActive = false;
        manualSpeechStopping = false;
        accumulatedSpeech.setLength(0);
        latestPartialSpeech = "";
        consecutiveHardSpeechErrors = 0;
        destroyRecognizerOnly();

        if (pendingCall == null) return;

        JSObject res = new JSObject();
        if (cancelled) {
            res.put("transcript", "");
            res.put("status", "cancelled");
            pendingCall.resolve(res);
            return;
        }
        if (forcedErrorStatus != null && finalTranscript.isEmpty()) {
            res.put("transcript", "");
            res.put("status", forcedErrorStatus);
            if (forcedErrorMessage != null && !forcedErrorMessage.isEmpty()) {
                res.put("message", forcedErrorMessage);
            }
            pendingCall.resolve(res);
            return;
        }

        res.put("transcript", finalTranscript);
        res.put("status", finalTranscript.isEmpty() ? "no-speech" : "ok");
        if (finalTranscript.isEmpty()) {
            res.put("message", "Suara belum terdengar. Coba ucapkan lebih dekat ke mikrofon.");
        }
        pendingCall.resolve(res);
    }

    private SpeechRecognizer createConfiguredSpeechRecognizer(Context ctx) {
        SpeechRecognizer recognizer = SpeechRecognizer.createSpeechRecognizer(ctx);
        recognizer.setRecognitionListener(new RecognitionListener() {
            @Override
            public void onReadyForSpeech(Bundle params) {
                consecutiveHardSpeechErrors = 0;
            }

            @Override public void onBeginningOfSpeech() {}
            @Override public void onRmsChanged(float rmsdB) {}
            @Override public void onBufferReceived(byte[] buffer) {}
            @Override public void onEndOfSpeech() {}
            @Override public void onEvent(int eventType, Bundle params) {}

            @Override
            public void onPartialResults(Bundle partialResults) {
                if ((!manualSpeechActive && !manualSpeechStopping) || partialResults == null) return;
                ArrayList<String> list = partialResults.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                if (list != null && !list.isEmpty() && list.get(0) != null) {
                    String partial = list.get(0).trim();
                    if (!partial.isEmpty()) {
                        consecutiveHardSpeechErrors = 0;
                        latestPartialSpeech = partial;
                        emitInterimTranscript(
                            combineSpeechSegments(accumulatedSpeech.toString(), latestPartialSpeech)
                        );
                    }
                }
            }

            @Override
            public void onResults(Bundle results) {
                recognizerCurrentlyListening = false;
                if (!manualSpeechActive && !manualSpeechStopping) return;

                String segment = "";
                if (results != null) {
                    ArrayList<String> list = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                    if (list != null && !list.isEmpty() && list.get(0) != null) {
                        segment = list.get(0).trim();
                    }
                }

                consecutiveHardSpeechErrors = 0;
                if (!segment.isEmpty()) {
                    appendAccumulatedSegment(segment);
                    latestPartialSpeech = "";
                    emitInterimTranscript(accumulatedSpeech.toString());
                } else if (!latestPartialSpeech.isEmpty()) {
                    appendAccumulatedSegment(latestPartialSpeech);
                    latestPartialSpeech = "";
                    emitInterimTranscript(accumulatedSpeech.toString());
                }

                if (manualSpeechStopping) {
                    finishSpeechSession(false, null, null);
                } else if (manualSpeechActive) {
                    scheduleRestartListening(120L, false);
                }
            }

            @Override
            public void onError(int error) {
                recognizerCurrentlyListening = false;
                if (manualSpeechStopping) {
                    finishSpeechSession(false, null, null);
                    return;
                }
                if (!manualSpeechActive) return;

                if (!latestPartialSpeech.isEmpty()) {
                    appendAccumulatedSegment(latestPartialSpeech);
                    latestPartialSpeech = "";
                    emitInterimTranscript(accumulatedSpeech.toString());
                }

                // Keep listening continuously across pauses until the user taps Stop manually.
                if (error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT) {
                    consecutiveHardSpeechErrors = 0;
                    scheduleRestartListening(180L, false);
                    return;
                }
                if (error == SpeechRecognizer.ERROR_RECOGNIZER_BUSY || error == SpeechRecognizer.ERROR_CLIENT) {
                    consecutiveHardSpeechErrors += 1;
                    if (consecutiveHardSpeechErrors <= 4) {
                        scheduleRestartListening(320L, true);
                        return;
                    }
                }

                if (error == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) {
                    finishSpeechSession(false, "permission-denied", "Izin mikrofon belum aktif untuk Taksa.");
                } else if (error == SpeechRecognizer.ERROR_AUDIO) {
                    finishSpeechSession(false, "error", "Mikrofon sedang dipakai aplikasi lain atau gagal diakses.");
                } else if (error == SpeechRecognizer.ERROR_NETWORK || error == SpeechRecognizer.ERROR_NETWORK_TIMEOUT) {
                    finishSpeechSession(
                        false,
                        "error",
                        "Pengenal suara butuh koneksi atau paket bahasa Indonesia offline di HP."
                    );
                } else {
                    finishSpeechSession(false, "error", "Gagal merekam suara di perangkat ini. Coba lagi sebentar.");
                }
            }
        });
        return recognizer;
    }

    private void scheduleRestartListening(long delayMs, boolean recreateRecognizer) {
        cancelPendingSpeechRunnables();
        if (!manualSpeechActive || manualSpeechStopping || activeSpeechCall == null) return;

        pendingSpeechRestart = () -> {
            pendingSpeechRestart = null;
            if (!manualSpeechActive || manualSpeechStopping || activeSpeechCall == null) return;
            Context ctx = getContext();
            if (ctx == null) {
                finishSpeechSession(false, "error", "Layar aplikasi tidak aktif.");
                return;
            }
            if (recreateRecognizer || activeSpeechRecognizer == null) {
                destroyRecognizerOnly();
                activeSpeechRecognizer = createConfiguredSpeechRecognizer(ctx);
            }
            if (activeSpeechRecognizer == null) {
                finishSpeechSession(false, "unavailable", "Layanan pengenal suara Android tidak tersedia.");
                return;
            }
            try {
                recognizerCurrentlyListening = true;
                activeSpeechRecognizer.startListening(buildDirectListenIntent(ctx, activeSpeechLanguage));
            } catch (Exception ex) {
                recognizerCurrentlyListening = false;
                consecutiveHardSpeechErrors += 1;
                if (consecutiveHardSpeechErrors <= 3) {
                    scheduleRestartListening(350L, true);
                } else {
                    finishSpeechSession(false, "error", "Gagal memulai mikrofon Android: " + ex.getMessage());
                }
            }
        };
        mainHandler.postDelayed(pendingSpeechRestart, delayMs);
    }

    private void startDirectSpeechRecognizer(PluginCall call, String language) {
        AppCompatActivity activity = getActivity();
        Context ctx = getContext();
        if (activity == null || ctx == null || !SpeechRecognizer.isRecognitionAvailable(ctx)) {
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
            finishSpeechSession(true, null, null);
            activeSpeechCall = call;
            manualSpeechActive = true;
            manualSpeechStopping = false;
            activeSpeechLanguage = language != null && !language.trim().isEmpty() ? language : "id-ID";
            accumulatedSpeech.setLength(0);
            latestPartialSpeech = "";
            consecutiveHardSpeechErrors = 0;

            activeSpeechRecognizer = createConfiguredSpeechRecognizer(ctx);
            try {
                recognizerCurrentlyListening = true;
                activeSpeechRecognizer.startListening(buildDirectListenIntent(ctx, activeSpeechLanguage));
            } catch (Exception ex) {
                recognizerCurrentlyListening = false;
                finishSpeechSession(false, "error", "Gagal memulai mikrofon Android: " + ex.getMessage());
            }
        });
    }

    @PluginMethod
    public void stopSpeechInput(PluginCall call) {
        AppCompatActivity activity = getActivity();
        if (activity != null) {
            activity.runOnUiThread(() -> {
                if (activeSpeechCall == null) return;
                cancelPendingSpeechRunnables();
                manualSpeechActive = false;
                manualSpeechStopping = true;
                SpeechRecognizer sr = activeSpeechRecognizer;
                if (sr != null && recognizerCurrentlyListening) {
                    try {
                        sr.stopListening();
                    } catch (Exception ignored) {
                        finishSpeechSession(false, null, null);
                        return;
                    }
                    pendingSpeechStopFlush = () -> {
                        pendingSpeechStopFlush = null;
                        if (activeSpeechCall != null) {
                            finishSpeechSession(false, null, null);
                        }
                    };
                    mainHandler.postDelayed(pendingSpeechStopFlush, 450L);
                } else {
                    finishSpeechSession(false, null, null);
                }
            });
        } else {
            finishSpeechSession(false, null, null);
        }
        JSObject res = new JSObject();
        res.put("stopped", true);
        call.resolve(res);
    }

    @PluginMethod
    public void cancelSpeechInput(PluginCall call) {
        AppCompatActivity activity = getActivity();
        if (activity != null) {
            activity.runOnUiThread(() -> finishSpeechSession(true, null, null));
        } else {
            finishSpeechSession(true, null, null);
        }
        JSObject res = new JSObject();
        res.put("cancelled", true);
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

    private boolean hasPersistedFolderPermission(Context ctx, Uri treeUri) {
        if (ctx == null || treeUri == null) return false;
        String target = treeUri.toString();
        List<UriPermission> perms = ctx.getContentResolver().getPersistedUriPermissions();
        for (UriPermission perm : perms) {
            if (
                perm.getUri() != null &&
                target.equals(perm.getUri().toString()) &&
                perm.isReadPermission() &&
                perm.isWritePermission()
            ) {
                return true;
            }
        }
        return false;
    }

    private String formatSafFolderLabel(Uri treeUri) {
        if (treeUri == null) return "Folder Backup";
        try {
            String docId = DocumentsContract.getTreeDocumentId(treeUri);
            if (docId != null && !docId.trim().isEmpty()) {
                String clean = docId.trim();
                if (clean.startsWith("primary:")) {
                    String rest = clean.substring("primary:".length());
                    return rest.isEmpty() ? "Penyimpanan Internal" : rest;
                }
                return clean.replace(":", " / ");
            }
        } catch (Exception ignored) {
            // Fall back to URI last path segment.
        }
        String last = treeUri.getLastPathSegment();
        return (last != null && !last.trim().isEmpty()) ? last.trim() : "Folder Backup";
    }

    private static final class SafChildDoc {
        final String docId;
        final String displayName;
        final long lastModified;

        SafChildDoc(String docId, String displayName, long lastModified) {
            this.docId = docId;
            this.displayName = displayName;
            this.lastModified = lastModified;
        }
    }

    private List<SafChildDoc> listSafChildren(ContentResolver cr, Uri treeUri) {
        List<SafChildDoc> items = new ArrayList<>();
        String treeDocId = DocumentsContract.getTreeDocumentId(treeUri);
        Uri childrenUri = DocumentsContract.buildChildDocumentsUriUsingTree(treeUri, treeDocId);
        String[] projection = new String[] {
            DocumentsContract.Document.COLUMN_DOCUMENT_ID,
            DocumentsContract.Document.COLUMN_DISPLAY_NAME,
            DocumentsContract.Document.COLUMN_LAST_MODIFIED,
        };
        try (Cursor cursor = cr.query(childrenUri, projection, null, null, null)) {
            if (cursor == null) return items;
            int idIdx = cursor.getColumnIndex(DocumentsContract.Document.COLUMN_DOCUMENT_ID);
            int nameIdx = cursor.getColumnIndex(DocumentsContract.Document.COLUMN_DISPLAY_NAME);
            int modIdx = cursor.getColumnIndex(DocumentsContract.Document.COLUMN_LAST_MODIFIED);
            while (cursor.moveToNext()) {
                String docId = idIdx >= 0 ? cursor.getString(idIdx) : null;
                String name = nameIdx >= 0 ? cursor.getString(nameIdx) : null;
                long modified = (modIdx >= 0 && !cursor.isNull(modIdx)) ? cursor.getLong(modIdx) : 0L;
                if (docId != null && name != null) {
                    items.add(new SafChildDoc(docId, name, modified));
                }
            }
        }
        return items;
    }

    private void upsertSafJsonDocument(
        ContentResolver cr,
        Uri treeUri,
        Uri parentDocUri,
        Map<String, SafChildDoc> existingByLowerName,
        String fileName,
        byte[] contentBytes
    ) throws Exception {
        SafChildDoc existing = existingByLowerName.get(fileName.toLowerCase(Locale.US));
        Uri targetUri;
        if (existing != null) {
            targetUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, existing.docId);
        } else {
            targetUri = DocumentsContract.createDocument(cr, parentDocUri, "application/json", fileName);
            if (targetUri == null) {
                throw new IllegalStateException("Gagal membuat berkas " + fileName + " di folder pilihan.");
            }
        }

        OutputStream out = null;
        try {
            try {
                out = cr.openOutputStream(targetUri, "wt");
            } catch (Exception ignored) {
                out = cr.openOutputStream(targetUri, "w");
            }
            if (out == null) {
                throw new IllegalStateException("Tidak dapat membuka aliran tulis untuk " + fileName);
            }
            out.write(contentBytes);
            out.flush();
        } finally {
            if (out != null) {
                try {
                    out.close();
                } catch (Exception ignored) {
                    // Ignore close error.
                }
            }
        }
    }

    @PluginMethod
    public void getBackupFolderStatus(PluginCall call) {
        Context ctx = getContext();
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String savedUri = prefs.getString(KEY_AUTOBACKUP_TREE_URI, null);
        String savedLabel = prefs.getString(KEY_AUTOBACKUP_FOLDER_LABEL, null);

        if (savedUri == null || savedUri.trim().isEmpty()) {
            JSObject res = new JSObject();
            res.put("configured", false);
            res.put("hasPermission", false);
            res.put("folderLabel", "");
            res.put("backupCount", 0);
            call.resolve(res);
            return;
        }

        Uri treeUri = Uri.parse(savedUri);
        boolean hasPerm = hasPersistedFolderPermission(ctx, treeUri);
        if (!hasPerm) {
            JSObject res = new JSObject();
            res.put("configured", true);
            res.put("hasPermission", false);
            res.put("folderLabel", savedLabel != null ? savedLabel : formatSafFolderLabel(treeUri));
            res.put("backupCount", 0);
            call.resolve(res);
            return;
        }

        backupExecutor.execute(() -> {
            int dailyCount = 0;
            long latestModified = 0L;
            boolean hasLatest = false;
            boolean accessible = true;
            try {
                List<SafChildDoc> docs = listSafChildren(ctx.getContentResolver(), treeUri);
                for (SafChildDoc doc : docs) {
                    if (doc.displayName.equalsIgnoreCase(AUTOBACKUP_LATEST_NAME)) {
                        hasLatest = true;
                        latestModified = Math.max(latestModified, doc.lastModified);
                    } else if (AUTOBACKUP_DAILY_PATTERN.matcher(doc.displayName).matches()) {
                        dailyCount += 1;
                        latestModified = Math.max(latestModified, doc.lastModified);
                    }
                }
            } catch (Exception ex) {
                accessible = false;
            }

            JSObject res = new JSObject();
            res.put("configured", true);
            res.put("hasPermission", accessible);
            res.put("folderLabel", savedLabel != null ? savedLabel : formatSafFolderLabel(treeUri));
            res.put("backupCount", dailyCount);
            res.put("hasLatestFile", hasLatest);
            if (latestModified > 0L) {
                res.put("latestModifiedMs", latestModified);
            }
            call.resolve(res);
        });
    }

    @PluginMethod
    public void pickBackupFolder(PluginCall call) {
        try {
            Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
            intent.addFlags(
                Intent.FLAG_GRANT_READ_URI_PERMISSION |
                Intent.FLAG_GRANT_WRITE_URI_PERMISSION |
                Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION |
                Intent.FLAG_GRANT_PREFIX_URI_PERMISSION
            );
            startActivityForResult(call, intent, "onBackupFolderPicked");
        } catch (Exception ex) {
            JSObject res = new JSObject();
            res.put("picked", false);
            res.put("cancelled", false);
            res.put("error", "Pemilih folder Android tidak tersedia di perangkat ini.");
            call.resolve(res);
        }
    }

    @ActivityCallback
    private void onBackupFolderPicked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result == null || result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            JSObject res = new JSObject();
            res.put("picked", false);
            res.put("cancelled", true);
            call.resolve(res);
            return;
        }

        Uri treeUri = result.getData().getData();
        if (treeUri == null) {
            JSObject res = new JSObject();
            res.put("picked", false);
            res.put("cancelled", true);
            call.resolve(res);
            return;
        }

        Context ctx = getContext();
        try {
            int takeFlags = Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
            ctx.getContentResolver().takePersistableUriPermission(treeUri, takeFlags);
            String label = formatSafFolderLabel(treeUri);
            SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            prefs
                .edit()
                .putString(KEY_AUTOBACKUP_TREE_URI, treeUri.toString())
                .putString(KEY_AUTOBACKUP_FOLDER_LABEL, label)
                .apply();

            JSObject res = new JSObject();
            res.put("picked", true);
            res.put("cancelled", false);
            res.put("folderLabel", label);
            call.resolve(res);
        } catch (Exception ex) {
            JSObject res = new JSObject();
            res.put("picked", false);
            res.put("cancelled", false);
            res.put("error", "Gagal menyimpan izin folder pilihan: " + ex.getMessage());
            call.resolve(res);
        }
    }

    @PluginMethod
    public void clearBackupFolder(PluginCall call) {
        Context ctx = getContext();
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String savedUri = prefs.getString(KEY_AUTOBACKUP_TREE_URI, null);
        if (savedUri != null && !savedUri.trim().isEmpty()) {
            try {
                ctx.getContentResolver().releasePersistableUriPermission(
                    Uri.parse(savedUri),
                    Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                );
            } catch (Exception ignored) {
                // Ignore if permission was already revoked externally.
            }
        }
        prefs.edit().remove(KEY_AUTOBACKUP_TREE_URI).remove(KEY_AUTOBACKUP_FOLDER_LABEL).apply();
        JSObject res = new JSObject();
        res.put("cleared", true);
        call.resolve(res);
    }

    @PluginMethod
    public void writeAutoBackupFile(PluginCall call) {
        String jsonContent = call.getString("jsonContent", "");
        String dateKey = call.getString("dateKey", "");
        int keepDays = Math.max(1, Math.min(30, call.getInt("keepDays", 7)));

        if (jsonContent == null || jsonContent.trim().isEmpty()) {
            JSObject res = new JSObject();
            res.put("written", false);
            res.put("error", "Isi cadangan JSON kosong.");
            call.resolve(res);
            return;
        }

        Context ctx = getContext();
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String savedUri = prefs.getString(KEY_AUTOBACKUP_TREE_URI, null);
        String savedLabel = prefs.getString(KEY_AUTOBACKUP_FOLDER_LABEL, "Folder Backup");
        if (savedUri == null || savedUri.trim().isEmpty()) {
            JSObject res = new JSObject();
            res.put("written", false);
            res.put("permissionLost", true);
            res.put("error", "Folder backup otomatis belum dipilih.");
            call.resolve(res);
            return;
        }

        Uri treeUri = Uri.parse(savedUri);
        if (!hasPersistedFolderPermission(ctx, treeUri)) {
            JSObject res = new JSObject();
            res.put("written", false);
            res.put("permissionLost", true);
            res.put("error", "Izin akses folder backup tercabut. Pilih ulang folder di Pengaturan.");
            call.resolve(res);
            return;
        }

        backupExecutor.execute(() -> {
            try {
                ContentResolver cr = ctx.getContentResolver();
                String treeDocId = DocumentsContract.getTreeDocumentId(treeUri);
                Uri parentDocUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, treeDocId);

                List<SafChildDoc> docs = listSafChildren(cr, treeUri);
                Map<String, SafChildDoc> byLowerName = new HashMap<>();
                for (SafChildDoc doc : docs) {
                    byLowerName.put(doc.displayName.toLowerCase(Locale.US), doc);
                }

                byte[] utf8Bytes = jsonContent.getBytes(StandardCharsets.UTF_8);
                upsertSafJsonDocument(cr, treeUri, parentDocUri, byLowerName, AUTOBACKUP_LATEST_NAME, utf8Bytes);

                String dailyFileName = "";
                if (dateKey != null && dateKey.matches("^\\d{4}-\\d{2}-\\d{2}$")) {
                    dailyFileName = "taksa-autobackup-" + dateKey + ".json";
                    upsertSafJsonDocument(cr, treeUri, parentDocUri, byLowerName, dailyFileName, utf8Bytes);
                }

                // Re-list and prune daily rolling snapshots older than keepDays (never touch unrelated files)
                List<SafChildDoc> updatedDocs = listSafChildren(cr, treeUri);
                List<SafChildDoc> dailyDocs = new ArrayList<>();
                for (SafChildDoc doc : updatedDocs) {
                    Matcher m = AUTOBACKUP_DAILY_PATTERN.matcher(doc.displayName);
                    if (m.matches()) {
                        dailyDocs.add(doc);
                    }
                }
                Collections.sort(dailyDocs, (a, b) -> b.displayName.compareToIgnoreCase(a.displayName));

                int keptCount = Math.min(dailyDocs.size(), keepDays);
                for (int i = keepDays; i < dailyDocs.size(); i += 1) {
                    SafChildDoc stale = dailyDocs.get(i);
                    try {
                        Uri staleUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, stale.docId);
                        DocumentsContract.deleteDocument(cr, staleUri);
                    } catch (Exception ignored) {
                        // Ignore individual delete failure so fresh backup still succeeds.
                    }
                }

                JSObject res = new JSObject();
                res.put("written", true);
                res.put("folderLabel", savedLabel);
                res.put("latestFileName", AUTOBACKUP_LATEST_NAME);
                res.put("dailyFileName", dailyFileName);
                res.put("keptSnapshots", keptCount);
                call.resolve(res);
            } catch (Exception ex) {
                JSObject res = new JSObject();
                res.put("written", false);
                res.put("error", "Gagal menulis cadangan otomatis: " + ex.getMessage());
                call.resolve(res);
            }
        });
    }

    @PluginMethod
    public void readLatestAutoBackup(PluginCall call) {
        Context ctx = getContext();
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String savedUri = prefs.getString(KEY_AUTOBACKUP_TREE_URI, null);
        if (savedUri == null || savedUri.trim().isEmpty()) {
            JSObject res = new JSObject();
            res.put("found", false);
            res.put("error", "Folder backup otomatis belum dipilih.");
            call.resolve(res);
            return;
        }

        Uri treeUri = Uri.parse(savedUri);
        if (!hasPersistedFolderPermission(ctx, treeUri)) {
            JSObject res = new JSObject();
            res.put("found", false);
            res.put("error", "Izin folder backup tercabut. Pilih ulang folder terlebih dahulu.");
            call.resolve(res);
            return;
        }

        backupExecutor.execute(() -> {
            try {
                ContentResolver cr = ctx.getContentResolver();
                List<SafChildDoc> docs = listSafChildren(cr, treeUri);
                SafChildDoc latestDoc = null;
                List<SafChildDoc> dailyDocs = new ArrayList<>();

                for (SafChildDoc doc : docs) {
                    if (doc.displayName.equalsIgnoreCase(AUTOBACKUP_LATEST_NAME)) {
                        latestDoc = doc;
                    } else if (AUTOBACKUP_DAILY_PATTERN.matcher(doc.displayName).matches()) {
                        dailyDocs.add(doc);
                    }
                }

                if (latestDoc == null && !dailyDocs.isEmpty()) {
                    Collections.sort(dailyDocs, (a, b) -> b.displayName.compareToIgnoreCase(a.displayName));
                    latestDoc = dailyDocs.get(0);
                }

                if (latestDoc == null) {
                    JSObject res = new JSObject();
                    res.put("found", false);
                    res.put("error", "Belum ada berkas cadangan Taksa di folder tersebut.");
                    call.resolve(res);
                    return;
                }

                Uri docUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, latestDoc.docId);
                ByteArrayOutputStream buffer = new ByteArrayOutputStream();
                try (InputStream in = cr.openInputStream(docUri)) {
                    if (in == null) {
                        throw new IllegalStateException("Tidak dapat membaca berkas cadangan.");
                    }
                    byte[] chunk = new byte[8192];
                    int read;
                    int total = 0;
                    while ((read = in.read(chunk)) != -1) {
                        total += read;
                        if (total > MAX_BACKUP_READ_BYTES) {
                            throw new IllegalStateException("Ukuran berkas cadangan melebihi batas 15 MB.");
                        }
                        buffer.write(chunk, 0, read);
                    }
                }

                String jsonText = buffer.toString(StandardCharsets.UTF_8.name());
                JSObject res = new JSObject();
                res.put("found", true);
                res.put("fileName", latestDoc.displayName);
                res.put("jsonContent", jsonText);
                res.put("modifiedMs", latestDoc.lastModified);
                call.resolve(res);
            } catch (Exception ex) {
                JSObject res = new JSObject();
                res.put("found", false);
                res.put("error", "Gagal membaca cadangan dari folder: " + ex.getMessage());
                call.resolve(res);
            }
        });
    }
}

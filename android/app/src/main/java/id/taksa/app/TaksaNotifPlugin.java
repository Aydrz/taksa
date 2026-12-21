package id.taksa.app;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.provider.Settings;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.lang.ref.WeakReference;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

@CapacitorPlugin(name = "TaksaNotif")
public class TaksaNotifPlugin extends Plugin {

    static final String PREFS_NAME = "taksa_notif_capture";
    static final String KEY_CAPTURE_ENABLED = "capture_enabled";
    static final String KEY_NOTIF_BUFFER = "notif_buffer_json";
    static final String KEY_SHARE_BUFFER = "share_buffer_json";
    private static final int MAX_BUFFERED_ITEMS = 30;
    private static final long DEDUPE_WINDOW_MS = 15_000L;
    private static final String EVENT_BANK_NOTIF = "bankNotificationCaptured";
    private static final String EVENT_SHARED_TEXT = "sharedTextReceived";

    private static final Object BUFFER_LOCK = new Object();
    private static volatile WeakReference<TaksaNotifPlugin> activeInstance = new WeakReference<>(null);

    @Override
    public void load() {
        super.load();
        activeInstance = new WeakReference<>(this);
    }

    @Override
    protected void handleOnDestroy() {
        TaksaNotifPlugin current = activeInstance.get();
        if (current == this) {
            activeInstance = new WeakReference<>(null);
        }
        super.handleOnDestroy();
    }

    static boolean isCaptureEnabled(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        return prefs.getBoolean(KEY_CAPTURE_ENABLED, false);
    }

    static boolean isNotificationAccessGranted(Context context) {
        String flat = Settings.Secure.getString(
            context.getContentResolver(),
            "enabled_notification_listeners"
        );
        if (flat == null || flat.isEmpty()) {
            return false;
        }
        String pkg = context.getPackageName();
        return flat.contains(pkg + "/") && flat.contains("TaksaNotificationListener");
    }

    static void recordBankNotification(
        Context context,
        String packageName,
        String appLabel,
        String title,
        String text,
        long timestampMs
    ) {
        JSObject livePayload = null;
        synchronized (BUFFER_LOCK) {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            JSONArray array = parseJsonArray(prefs.getString(KEY_NOTIF_BUFFER, "[]"));

            for (int i = array.length() - 1; i >= 0; i--) {
                JSONObject prev = array.optJSONObject(i);
                if (prev == null) continue;
                long prevTs = prev.optLong("timestampMs", 0L);
                if (Math.abs(timestampMs - prevTs) <= DEDUPE_WINDOW_MS
                    && packageName.equals(prev.optString("packageName"))
                    && title.equals(prev.optString("title"))
                    && text.equals(prev.optString("text"))) {
                    return;
                }
            }

            try {
                JSONObject item = new JSONObject();
                item.put("packageName", packageName);
                item.put("appLabel", appLabel);
                item.put("title", title);
                item.put("text", text);
                item.put("timestampMs", timestampMs);
                array.put(item);
                JSONArray trimmed = trimTail(array, MAX_BUFFERED_ITEMS);
                prefs.edit().putString(KEY_NOTIF_BUFFER, trimmed.toString()).apply();

                livePayload = new JSObject();
                livePayload.put("packageName", packageName);
                livePayload.put("appLabel", appLabel);
                livePayload.put("title", title);
                livePayload.put("text", text);
                livePayload.put("timestampMs", timestampMs);
            } catch (JSONException ignored) {
                return;
            }
        }

        TaksaNotifPlugin plugin = activeInstance.get();
        if (plugin != null && livePayload != null) {
            plugin.notifyListeners(EVENT_BANK_NOTIF, livePayload, false);
        }
    }

    static void recordSharedText(Context context, String rawText) {
        if (rawText == null) return;
        String cleaned = rawText.trim();
        if (cleaned.isEmpty()) return;
        if (cleaned.length() > 4000) {
            cleaned = cleaned.substring(0, 4000);
        }
        long now = System.currentTimeMillis();

        JSObject livePayload = null;
        synchronized (BUFFER_LOCK) {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            JSONArray array = parseJsonArray(prefs.getString(KEY_SHARE_BUFFER, "[]"));
            try {
                JSONObject item = new JSONObject();
                item.put("text", cleaned);
                item.put("timestampMs", now);
                array.put(item);
                JSONArray trimmed = trimTail(array, MAX_BUFFERED_ITEMS);
                prefs.edit().putString(KEY_SHARE_BUFFER, trimmed.toString()).apply();

                livePayload = new JSObject();
                livePayload.put("text", cleaned);
                livePayload.put("timestampMs", now);
            } catch (JSONException ignored) {
                return;
            }
        }

        TaksaNotifPlugin plugin = activeInstance.get();
        if (plugin != null && livePayload != null) {
            plugin.notifyListeners(EVENT_SHARED_TEXT, livePayload, false);
        }
    }

    private static JSONArray parseJsonArray(String raw) {
        if (raw == null || raw.isEmpty()) {
            return new JSONArray();
        }
        try {
            return new JSONArray(raw);
        } catch (JSONException ex) {
            return new JSONArray();
        }
    }

    private static JSONArray trimTail(JSONArray source, int maxItems) {
        if (source.length() <= maxItems) {
            return source;
        }
        JSONArray result = new JSONArray();
        int start = source.length() - maxItems;
        for (int i = start; i < source.length(); i++) {
            Object item = source.opt(i);
            if (item != null) {
                result.put(item);
            }
        }
        return result;
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        Context ctx = getContext();
        int bufferedCount;
        synchronized (BUFFER_LOCK) {
            SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            JSONArray notifArr = parseJsonArray(prefs.getString(KEY_NOTIF_BUFFER, "[]"));
            JSONArray shareArr = parseJsonArray(prefs.getString(KEY_SHARE_BUFFER, "[]"));
            bufferedCount = notifArr.length() + shareArr.length();
        }

        JSObject res = new JSObject();
        res.put("supported", true);
        res.put("permissionGranted", isNotificationAccessGranted(ctx));
        res.put("captureEnabled", isCaptureEnabled(ctx));
        res.put("bufferedCount", bufferedCount);
        call.resolve(res);
    }

    @PluginMethod
    public void openNotificationAccessSettings(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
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
    public void setCaptureEnabled(PluginCall call) {
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", false));
        SharedPreferences prefs = getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putBoolean(KEY_CAPTURE_ENABLED, enabled).apply();

        JSObject res = new JSObject();
        res.put("enabled", enabled);
        call.resolve(res);
    }

    @PluginMethod
    public void drainCapturedNotifications(PluginCall call) {
        JSArray items = new JSArray();
        synchronized (BUFFER_LOCK) {
            SharedPreferences prefs = getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            JSONArray array = parseJsonArray(prefs.getString(KEY_NOTIF_BUFFER, "[]"));
            prefs.edit().putString(KEY_NOTIF_BUFFER, "[]").apply();

            for (int i = 0; i < array.length(); i++) {
                JSONObject obj = array.optJSONObject(i);
                if (obj == null) continue;
                JSObject jsItem = new JSObject();
                jsItem.put("packageName", obj.optString("packageName", ""));
                jsItem.put("appLabel", obj.optString("appLabel", ""));
                jsItem.put("title", obj.optString("title", ""));
                jsItem.put("text", obj.optString("text", ""));
                jsItem.put("timestampMs", obj.optLong("timestampMs", 0L));
                items.put(jsItem);
            }
        }

        JSObject res = new JSObject();
        res.put("items", items);
        call.resolve(res);
    }

    @PluginMethod
    public void drainSharedTexts(PluginCall call) {
        JSArray items = new JSArray();
        synchronized (BUFFER_LOCK) {
            SharedPreferences prefs = getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            JSONArray array = parseJsonArray(prefs.getString(KEY_SHARE_BUFFER, "[]"));
            prefs.edit().putString(KEY_SHARE_BUFFER, "[]").apply();

            for (int i = 0; i < array.length(); i++) {
                JSONObject obj = array.optJSONObject(i);
                if (obj == null) continue;
                JSObject jsItem = new JSObject();
                jsItem.put("text", obj.optString("text", ""));
                jsItem.put("timestampMs", obj.optLong("timestampMs", 0L));
                items.put(jsItem);
            }
        }

        JSObject res = new JSObject();
        res.put("items", items);
        call.resolve(res);
    }
}

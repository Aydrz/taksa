package id.taksa.app;

import android.content.Context;
import android.content.SharedPreferences;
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

/**
 * Local-only bridge for Android ACTION_SEND shared text handoff into Taksa's review queue.
 * Does not request system notification listener access.
 */
@CapacitorPlugin(name = "TaksaNotif")
public class TaksaNotifPlugin extends Plugin {

    static final String PREFS_NAME = "taksa_share_queue";
    static final String KEY_SHARE_BUFFER = "share_buffer_json";
    private static final int MAX_BUFFERED_ITEMS = 30;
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

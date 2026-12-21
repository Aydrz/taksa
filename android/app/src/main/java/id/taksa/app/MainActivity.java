package id.taksa.app;

import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import java.io.File;

public class MainActivity extends BridgeActivity {
    private static final String BOOT_PREFS = "taksa_webview_boot";
    private static final String KEY_APK_STAMP = "last_apk_update_stamp";

    @Override
    public void onCreate(Bundle savedInstanceState) {
        boolean apkUpdated = clearStaleServiceWorkerOnApkUpdate();
        registerPlugin(TaksaUpdaterPlugin.class);
        registerPlugin(TaksaNotifPlugin.class);
        registerPlugin(TaksaOcrPlugin.class);
        registerPlugin(TaksaDevicePlugin.class);
        super.onCreate(savedInstanceState);
        if (apkUpdated && getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().clearCache(true);
        }
        handleIncomingIntent(getIntent());
    }

    /**
     * Removes only WebView's Service Worker & CacheStorage folders when the APK is freshly
     * installed or updated so old PWA precache never shadows updated APK JS bundles.
     * IndexedDB and Local Storage are never touched.
     */
    private boolean clearStaleServiceWorkerOnApkUpdate() {
        try {
            PackageInfo info = getPackageManager().getPackageInfo(getPackageName(), 0);
            String stamp = info.versionName + ":" + info.lastUpdateTime;
            SharedPreferences prefs = getSharedPreferences(BOOT_PREFS, MODE_PRIVATE);
            String prev = prefs.getString(KEY_APK_STAMP, "");
            if (stamp.equals(prev)) {
                return false;
            }
            File dataRoot = Build.VERSION.SDK_INT >= Build.VERSION_CODES.N
                ? getDataDir()
                : getFilesDir().getParentFile();
            if (dataRoot != null) {
                deleteDirRecursive(new File(dataRoot, "app_webview/Default/Service Worker"));
                deleteDirRecursive(new File(dataRoot, "app_webview/Service Worker"));
                deleteDirRecursive(new File(dataRoot, "app_webview/Default/Code Cache"));
            }
            prefs.edit().putString(KEY_APK_STAMP, stamp).apply();
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    private static void deleteDirRecursive(File target) {
        if (target == null || !target.exists()) return;
        File[] children = target.listFiles();
        if (children != null) {
            for (File child : children) {
                deleteDirRecursive(child);
            }
        }
        //noinspection ResultOfMethodCallIgnored
        target.delete();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleIncomingIntent(intent);
    }

    private void handleIncomingIntent(Intent intent) {
        handleShareIntent(intent);
        handleShortcutIntent(intent);
    }

    private void handleShortcutIntent(Intent intent) {
        if (intent == null) return;
        Uri data = intent.getData();
        if (data != null && "taksa".equals(data.getScheme()) && "action".equals(data.getHost())) {
            String path = data.getPath();
            if (path != null && path.length() > 1) {
                String actionName = path.substring(1);
                TaksaDevicePlugin.recordShortcutAction(this, actionName);
                intent.setData(null);
            }
        }
    }

    private void handleShareIntent(Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        String type = intent.getType();
        if (!Intent.ACTION_SEND.equals(action) || type == null || !type.startsWith("text/")) {
            return;
        }
        String sharedText = intent.getStringExtra(Intent.EXTRA_TEXT);
        String subject = intent.getStringExtra(Intent.EXTRA_SUBJECT);
        StringBuilder combined = new StringBuilder();
        if (subject != null && !subject.trim().isEmpty()) {
            combined.append(subject.trim());
        }
        if (sharedText != null && !sharedText.trim().isEmpty()) {
            if (combined.length() > 0 && !sharedText.contains(combined.toString())) {
                combined.append(": ");
            }
            if (combined.length() == 0 || !sharedText.contains(combined.toString())) {
                combined.append(sharedText.trim());
            } else {
                combined.setLength(0);
                combined.append(sharedText.trim());
            }
        }
        if (combined.length() > 0) {
            TaksaNotifPlugin.recordSharedText(this, combined.toString());
            intent.removeExtra(Intent.EXTRA_TEXT);
            intent.removeExtra(Intent.EXTRA_SUBJECT);
        }
    }
}

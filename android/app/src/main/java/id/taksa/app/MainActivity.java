package id.taksa.app;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(TaksaUpdaterPlugin.class);
        registerPlugin(TaksaNotifPlugin.class);
        registerPlugin(TaksaOcrPlugin.class);
        registerPlugin(TaksaDevicePlugin.class);
        super.onCreate(savedInstanceState);
        handleIncomingIntent(getIntent());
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

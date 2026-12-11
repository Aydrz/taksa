package id.taksa.app;

import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

@CapacitorPlugin(name = "TaksaUpdater")
public class TaksaUpdaterPlugin extends Plugin {

    private static final String EVENT_PROGRESS = "downloadProgress";
    private static final int MAX_REDIRECTS = 6;
    private static final long MIN_VALID_APK_BYTES = 100L * 1024L;
    private static final ExecutorService EXECUTOR = Executors.newSingleThreadExecutor();
    private final AtomicBoolean downloading = new AtomicBoolean(false);

    private static boolean isAllowedDownloadUrl(String rawUrl) {
        if (rawUrl == null || !rawUrl.startsWith("https://")) {
            return false;
        }
        try {
            URL url = new URL(rawUrl);
            String host = url.getHost();
            if (host == null) return false;
            String lower = host.toLowerCase(Locale.ROOT);
            return "github.com".equals(lower)
                || "objects.githubusercontent.com".equals(lower)
                || "release-assets.githubusercontent.com".equals(lower)
                || "codeload.github.com".equals(lower);
        } catch (Exception ex) {
            return false;
        }
    }

    private boolean canInstallUnknownApps() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            return true;
        }
        return getContext().getPackageManager().canRequestPackageInstalls();
    }

    private File getUpdatesDir() {
        File dir = new File(getContext().getCacheDir(), "updates");
        if (!dir.exists()) {
            //noinspection ResultOfMethodCallIgnored
            dir.mkdirs();
        }
        return dir;
    }

    private static String sanitizeVersionSlug(String rawVersion) {
        if (rawVersion == null || rawVersion.trim().isEmpty()) {
            return "latest";
        }
        return rawVersion.trim().replaceAll("[^a-zA-Z0-9._-]", "_");
    }

    private File resolveApkFile(String version) {
        return new File(getUpdatesDir(), "taksa-v" + sanitizeVersionSlug(version) + ".apk");
    }

    private static boolean hasValidApkHeader(File file) {
        if (!file.exists() || !file.isFile() || file.length() < MIN_VALID_APK_BYTES) {
            return false;
        }
        byte[] header = new byte[4];
        try (FileInputStream fis = new FileInputStream(file)) {
            int read = fis.read(header);
            return read == 4 && header[0] == 0x50 && header[1] == 0x4B && header[2] == 0x03 && header[3] == 0x04;
        } catch (IOException ex) {
            return false;
        }
    }

    private void launchApkInstaller(File apkFile) {
        String authority = getContext().getPackageName() + ".fileprovider";
        Uri apkUri = FileProvider.getUriForFile(getContext(), authority, apkFile);
        Intent intent = new Intent(Intent.ACTION_VIEW);
        intent.setDataAndType(apkUri, "application/vnd.android.package-archive");
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        getContext().startActivity(intent);
    }

    private void emitProgress(int percent, long receivedBytes, long totalBytes) {
        JSObject data = new JSObject();
        data.put("percent", percent);
        data.put("receivedBytes", receivedBytes);
        data.put("totalBytes", totalBytes);
        notifyListeners(EVENT_PROGRESS, data, false);
    }

    @PluginMethod
    public void canRequestPackageInstalls(PluginCall call) {
        JSObject res = new JSObject();
        res.put("granted", canInstallUnknownApps());
        call.resolve(res);
    }

    @PluginMethod
    public void openInstallPermissionSettings(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Intent intent = new Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:" + getContext().getPackageName())
            );
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            JSObject res = new JSObject();
            res.put("opened", true);
            res.put("granted", canInstallUnknownApps());
            call.resolve(res);
            return;
        }
        JSObject res = new JSObject();
        res.put("opened", false);
        res.put("granted", true);
        call.resolve(res);
    }

    @PluginMethod
    public void hasCachedApk(PluginCall call) {
        String version = call.getString("version", "latest");
        File apkFile = resolveApkFile(version);
        JSObject res = new JSObject();
        res.put("ready", hasValidApkHeader(apkFile));
        call.resolve(res);
    }

    @PluginMethod
    public void installCachedApk(PluginCall call) {
        String version = call.getString("version", "latest");
        File apkFile = resolveApkFile(version);
        if (!hasValidApkHeader(apkFile)) {
            call.reject("Berkas APK pembaruan belum tersedia di cache perangkat.");
            return;
        }
        if (!canInstallUnknownApps()) {
            JSObject res = new JSObject();
            res.put("status", "permission_required");
            call.resolve(res);
            return;
        }
        try {
            launchApkInstaller(apkFile);
            JSObject res = new JSObject();
            res.put("status", "installer_opened");
            call.resolve(res);
        } catch (Exception ex) {
            call.reject("Gagal membuka pemasang APK Android: " + ex.getMessage());
        }
    }

    @PluginMethod
    public void downloadAndInstallApk(PluginCall call) {
        String downloadUrl = call.getString("url", "");
        String version = call.getString("version", "latest");
        String expectedSha256 = call.getString("sha256", "");

        if (!isAllowedDownloadUrl(downloadUrl)) {
            call.reject("URL unduhan APK tidak berasal dari rilis GitHub resmi.");
            return;
        }

        if (!downloading.compareAndSet(false, true)) {
            call.reject("Proses unduhan pembaruan sedang berjalan.");
            return;
        }

        EXECUTOR.execute(() -> {
            HttpURLConnection conn = null;
            File updatesDir = getUpdatesDir();
            File tempFile = new File(updatesDir, "taksa-update.apk.part");
            File finalFile = resolveApkFile(version);

            try {
                File[] existing = updatesDir.listFiles();
                if (existing != null) {
                    for (File item : existing) {
                        //noinspection ResultOfMethodCallIgnored
                        item.delete();
                    }
                }

                String currentUrl = downloadUrl;
                for (int hop = 0; hop <= MAX_REDIRECTS; hop++) {
                    if (!isAllowedDownloadUrl(currentUrl)) {
                        call.reject("Pengalihan unduhan menuju domain yang tidak tepercaya.");
                        return;
                    }
                    URL parsed = new URL(currentUrl);
                    conn = (HttpURLConnection) parsed.openConnection();
                    conn.setInstanceFollowRedirects(false);
                    conn.setConnectTimeout(15000);
                    conn.setReadTimeout(30000);
                    conn.setRequestMethod("GET");
                    conn.setRequestProperty("User-Agent", "TaksaUpdater/1.0");
                    conn.setRequestProperty("Accept", "application/vnd.android.package-archive,application/octet-stream,*/*");

                    int status = conn.getResponseCode();
                    if (
                        status == HttpURLConnection.HTTP_MOVED_TEMP
                            || status == HttpURLConnection.HTTP_MOVED_PERM
                            || status == HttpURLConnection.HTTP_SEE_OTHER
                            || status == 307
                            || status == 308
                    ) {
                        String location = conn.getHeaderField("Location");
                        conn.disconnect();
                        conn = null;
                        if (location == null || location.trim().isEmpty()) {
                            call.reject("Tautan unduhan rilis tidak lengkap.");
                            return;
                        }
                        currentUrl = new URL(parsed, location).toString();
                        continue;
                    }

                    if (status != HttpURLConnection.HTTP_OK) {
                        call.reject("Gagal mengunduh APK (HTTP " + status + ").");
                        return;
                    }
                    break;
                }

                if (conn == null) {
                    call.reject("Terlalu banyak pengalihan saat mengunduh APK.");
                    return;
                }

                long totalBytes = conn.getContentLengthLong();
                long receivedBytes = 0;
                int lastPercent = -1;
                long lastEmitAt = 0L;

                MessageDigest digest = MessageDigest.getInstance("SHA-256");
                byte[] buffer = new byte[16 * 1024];

                try (
                    InputStream input = new BufferedInputStream(conn.getInputStream());
                    FileOutputStream output = new FileOutputStream(tempFile)
                ) {
                    emitProgress(0, 0L, totalBytes);
                    int count;
                    while ((count = input.read(buffer)) != -1) {
                        output.write(buffer, 0, count);
                        digest.update(buffer, 0, count);
                        receivedBytes += count;

                        int percent = totalBytes > 0 ? (int) Math.min(99L, (receivedBytes * 100L) / totalBytes) : -1;
                        long now = System.currentTimeMillis();
                        if (now - lastEmitAt >= 150L || (percent >= 0 && percent != lastPercent)) {
                            lastEmitAt = now;
                            lastPercent = percent;
                            emitProgress(percent, receivedBytes, totalBytes);
                        }
                    }
                    output.flush();
                }

                if (!hasValidApkHeader(tempFile)) {
                    //noinspection ResultOfMethodCallIgnored
                    tempFile.delete();
                    call.reject("Berkas yang diunduh bukan paket APK Android yang valid.");
                    return;
                }

                byte[] hashBytes = digest.digest();
                StringBuilder hex = new StringBuilder(hashBytes.length * 2);
                for (byte b : hashBytes) {
                    hex.append(String.format(Locale.ROOT, "%02X", b));
                }
                String actualSha256 = hex.toString();

                if (expectedSha256 != null && expectedSha256.trim().length() == 64) {
                    if (!actualSha256.equalsIgnoreCase(expectedSha256.trim())) {
                        //noinspection ResultOfMethodCallIgnored
                        tempFile.delete();
                        call.reject("Checksum APK tidak cocok (SHA-256). Unduhan dibatalkan demi keamanan.");
                        return;
                    }
                }

                if (finalFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    finalFile.delete();
                }
                if (!tempFile.renameTo(finalFile)) {
                    call.reject("Gagal menyimpan berkas APK di penyimpanan sementara aplikasi.");
                    return;
                }

                emitProgress(100, receivedBytes, totalBytes > 0 ? totalBytes : receivedBytes);

                JSObject res = new JSObject();
                res.put("sha256", actualSha256);
                res.put("bytes", receivedBytes);

                if (!canInstallUnknownApps()) {
                    res.put("status", "permission_required");
                    call.resolve(res);
                    return;
                }

                launchApkInstaller(finalFile);
                res.put("status", "installer_opened");
                call.resolve(res);
            } catch (Exception ex) {
                if (tempFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    tempFile.delete();
                }
                call.reject("Gagal mengunduh pembaruan APK: " + ex.getMessage());
            } finally {
                if (conn != null) {
                    conn.disconnect();
                }
                downloading.set(false);
            }
        });
    }
}

package id.taksa.app;

import android.Manifest;
import android.app.Activity;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Matrix;
import android.graphics.Rect;
import android.media.ExifInterface;
import android.net.Uri;
import android.provider.MediaStore;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;

/**
 * Local-only on-device receipt OCR powered by Google ML Kit Text Recognition (bundled model).
 * Supports native Android camera capture (with runtime CAMERA permission + EXIF orientation),
 * native gallery picking, and 2D spatial row reconstruction so two-column receipts keep item
 * labels aligned with their right-hand prices.
 */
@CapacitorPlugin(
    name = "TaksaOcr",
    permissions = {
        @Permission(alias = "camera", strings = { Manifest.permission.CAMERA })
    }
)
public class TaksaOcrPlugin extends Plugin {

    private static final int MAX_OCR_DIMENSION = 2400;
    private static final int MAX_PREVIEW_DIMENSION = 640;

    private File pendingCaptureFile = null;

    private boolean hasCameraPermission() {
        return ContextCompat.checkSelfPermission(getContext(), Manifest.permission.CAMERA)
            == PackageManager.PERMISSION_GRANTED;
    }

    @PluginMethod
    public void captureReceiptPhoto(PluginCall call) {
        AppCompatActivity activity = getActivity();
        if (activity == null) {
            resolveStatus(call, "error", "", "", "Layar aplikasi tidak aktif.");
            return;
        }
        activity.runOnUiThread(() -> {
            if (!hasCameraPermission()) {
                requestPermissionForAlias("camera", call, "onCameraPermissionResult");
                return;
            }
            launchNativeCamera(call);
        });
    }

    @PermissionCallback
    private void onCameraPermissionResult(PluginCall call) {
        if (call == null) return;
        if (!hasCameraPermission()) {
            AppCompatActivity activity = getActivity();
            boolean canAskAgain =
                activity != null
                    && ActivityCompat.shouldShowRequestPermissionRationale(
                        activity,
                        Manifest.permission.CAMERA
                    );
            JSObject res = new JSObject();
            res.put("status", "permission-denied");
            res.put("text", "");
            res.put("previewDataUrl", "");
            res.put("engine", "mlkit-android");
            res.put("permanentlyDenied", !canAskAgain);
            res.put(
                "message",
                canAskAgain
                    ? "Izin kamera belum diberikan. Pilih Izinkan pada dialog Android untuk memfoto struk."
                    : "Izin kamera ditolak permanen. Aktifkan izin Kamera di Pengaturan Aplikasi Taksa."
            );
            call.resolve(res);
            return;
        }
        launchNativeCamera(call);
    }

    private void launchNativeCamera(PluginCall call) {
        Context ctx = getContext();
        AppCompatActivity activity = getActivity();
        if (ctx == null || activity == null) {
            resolveStatus(call, "error", "", "", "Konteks kamera tidak tersedia.");
            return;
        }

        try {
            File cacheDir = new File(ctx.getCacheDir(), "taksa_receipts");
            if (!cacheDir.exists()) {
                //noinspection ResultOfMethodCallIgnored
                cacheDir.mkdirs();
            }
            File photoFile = new File(cacheDir, "receipt_" + System.currentTimeMillis() + ".jpg");
            pendingCaptureFile = photoFile;

            Uri photoUri = FileProvider.getUriForFile(
                ctx,
                ctx.getPackageName() + ".fileprovider",
                photoFile
            );

            Intent cameraIntent = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
            cameraIntent.putExtra(MediaStore.EXTRA_OUTPUT, photoUri);
            cameraIntent.addFlags(
                Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION
            );
            cameraIntent.setClipData(ClipData.newRawUri("receipt", photoUri));

            activity.runOnUiThread(() -> {
                try {
                    startActivityForResult(call, cameraIntent, "onCameraPhotoResult");
                } catch (Exception ex) {
                    cleanupPendingCaptureFile();
                    resolveStatus(
                        call,
                        "error",
                        "",
                        "",
                        "Aplikasi kamera tidak ditemukan di perangkat ini."
                    );
                }
            });
        } catch (Exception ex) {
            cleanupPendingCaptureFile();
            resolveStatus(call, "error", "", "", "Gagal menyiapkan berkas foto struk: " + ex.getMessage());
        }
    }

    @ActivityCallback
    private void onCameraPhotoResult(PluginCall call, ActivityResult result) {
        if (call == null) {
            cleanupPendingCaptureFile();
            return;
        }
        File file = pendingCaptureFile;
        pendingCaptureFile = null;

        if (result == null || result.getResultCode() != Activity.RESULT_OK || file == null || !file.exists() || file.length() == 0) {
            safeDelete(file);
            resolveStatus(call, "cancelled", "", "", "");
            return;
        }

        try {
            int orientation = readExifOrientationFromFile(file.getAbsolutePath());
            Bitmap decoded = decodeScaledBitmapFromFile(file.getAbsolutePath(), MAX_OCR_DIMENSION);
            safeDelete(file);
            if (decoded == null) {
                resolveStatus(call, "error", "", "", "Foto struk tidak dapat dibaca. Coba foto ulang.");
                return;
            }
            Bitmap upright = applyExifRotation(decoded, orientation);
            runMlKitOnBitmap(call, upright, true);
        } catch (Exception ex) {
            safeDelete(file);
            resolveStatus(call, "error", "", "", "Gagal memproses foto struk: " + ex.getMessage());
        }
    }

    @PluginMethod
    public void pickReceiptFromGallery(PluginCall call) {
        AppCompatActivity activity = getActivity();
        if (activity == null) {
            resolveStatus(call, "error", "", "", "Layar aplikasi tidak aktif.");
            return;
        }
        Intent pickIntent = new Intent(Intent.ACTION_GET_CONTENT);
        pickIntent.setType("image/*");
        pickIntent.addCategory(Intent.CATEGORY_OPENABLE);
        pickIntent.putExtra(Intent.EXTRA_LOCAL_ONLY, true);

        activity.runOnUiThread(() -> {
            try {
                startActivityForResult(
                    call,
                    Intent.createChooser(pickIntent, "Pilih Foto Struk"),
                    "onGalleryPickResult"
                );
            } catch (Exception ex) {
                resolveStatus(call, "error", "", "", "Gagal membuka galeri foto: " + ex.getMessage());
            }
        });
    }

    @ActivityCallback
    private void onGalleryPickResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result == null || result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            resolveStatus(call, "cancelled", "", "", "");
            return;
        }
        Uri uri = result.getData().getData();
        if (uri == null) {
            resolveStatus(call, "cancelled", "", "", "");
            return;
        }

        Context ctx = getContext();
        if (ctx == null) {
            resolveStatus(call, "error", "", "", "Konteks aplikasi tidak aktif.");
            return;
        }

        try {
            ContentResolver resolver = ctx.getContentResolver();
            int orientation = readExifOrientationFromUri(resolver, uri);
            Bitmap decoded = decodeScaledBitmapFromUri(resolver, uri, MAX_OCR_DIMENSION);
            if (decoded == null) {
                resolveStatus(call, "error", "", "", "Gambar dari galeri tidak dapat dibaca.");
                return;
            }
            Bitmap upright = applyExifRotation(decoded, orientation);
            runMlKitOnBitmap(call, upright, true);
        } catch (Exception ex) {
            resolveStatus(call, "error", "", "", "Gagal memuat foto dari galeri: " + ex.getMessage());
        }
    }

    @PluginMethod
    public void recognizeBase64(PluginCall call) {
        String base64 = call.getString("base64", "");
        if (base64 == null || base64.trim().isEmpty()) {
            call.reject("Data gambar struk kosong.");
            return;
        }

        final Bitmap bitmap;
        try {
            byte[] decoded = Base64.decode(base64, Base64.DEFAULT);
            bitmap = decodeScaledBitmapFromBytes(decoded, MAX_OCR_DIMENSION);
            if (bitmap == null) {
                call.reject("Gambar struk tidak dapat didekode.");
                return;
            }
        } catch (Exception ex) {
            call.reject("Format gambar struk tidak valid: " + ex.getMessage());
            return;
        }

        runMlKitOnBitmap(call, bitmap, false);
    }

    private void runMlKitOnBitmap(PluginCall call, Bitmap bitmap, boolean includePreview) {
        final String previewDataUrl = includePreview ? encodePreviewDataUrl(bitmap) : "";
        final TextRecognizer recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
        InputImage image = InputImage.fromBitmap(bitmap, 0);

        recognizer
            .process(image)
            .addOnSuccessListener(visionText -> {
                String orderedText = reconstructOrderedLines(visionText);
                JSObject res = new JSObject();
                res.put("text", orderedText);
                res.put("engine", "mlkit-android");
                res.put("previewDataUrl", previewDataUrl);
                if (orderedText.trim().isEmpty()) {
                    res.put("status", "no-text");
                    res.put(
                        "message",
                        "Teks pada foto struk tidak terbaca. Pastikan struk fokus, terang, dan tidak terlalu jauh."
                    );
                } else {
                    res.put("status", "ok");
                }
                call.resolve(res);
            })
            .addOnFailureListener(ex -> {
                if (includePreview) {
                    resolveStatus(
                        call,
                        "error",
                        "",
                        previewDataUrl,
                        "Gagal membaca teks struk dengan ML Kit: " + ex.getMessage()
                    );
                } else {
                    call.reject("Gagal membaca teks struk dengan ML Kit: " + ex.getMessage());
                }
            })
            .addOnCompleteListener(task -> {
                try {
                    recognizer.close();
                } catch (Exception ignored) {
                    // Ignore close exceptions.
                }
                if (!bitmap.isRecycled()) {
                    bitmap.recycle();
                }
            });
    }

    /**
     * Reconstructs true horizontal receipt rows from ML Kit 2D line bounding boxes.
     * Prevents two-column receipts (left item labels, right price column) from scrambling
     * into separate TextBlocks where "TOTAL BELANJA" and "24.500" end up 10 lines apart.
     */
    static String reconstructOrderedLines(Text visionText) {
        if (visionText == null) return "";
        List<LineBox> entries = new ArrayList<>();
        for (Text.TextBlock block : visionText.getTextBlocks()) {
            for (Text.Line line : block.getLines()) {
                String txt = line.getText() != null ? line.getText().trim() : "";
                if (txt.isEmpty()) continue;
                Rect box = line.getBoundingBox();
                if (box == null) {
                    return visionText.getText() != null ? visionText.getText() : "";
                }
                entries.add(new LineBox(txt, box));
            }
        }
        if (entries.isEmpty()) {
            return visionText.getText() != null ? visionText.getText() : "";
        }

        Collections.sort(
            entries,
            Comparator.comparingDouble((LineBox e) -> e.centerY).thenComparingInt(e -> e.left)
        );

        List<VisualRow> rows = new ArrayList<>();
        for (LineBox entry : entries) {
            VisualRow bestRow = null;
            double bestDelta = Double.MAX_VALUE;
            for (VisualRow row : rows) {
                double minHeight = Math.max(8.0, Math.min(entry.height, row.avgHeight));
                double tolerance = Math.max(10.0, minHeight * 0.62);
                double delta = Math.abs(entry.centerY - row.avgCenterY);
                if (delta <= tolerance && !row.overlapsHorizontally(entry) && delta < bestDelta) {
                    bestDelta = delta;
                    bestRow = row;
                }
            }
            if (bestRow != null) {
                bestRow.add(entry);
            } else {
                rows.add(new VisualRow(entry));
            }
        }

        Collections.sort(rows, Comparator.comparingDouble(r -> r.avgCenterY));

        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < rows.size(); i += 1) {
            VisualRow row = rows.get(i);
            Collections.sort(row.items, Comparator.comparingInt(e -> e.left));
            for (int j = 0; j < row.items.size(); j += 1) {
                if (j > 0) sb.append("   ");
                sb.append(row.items.get(j).text);
            }
            if (i + 1 < rows.size()) sb.append('\n');
        }
        return sb.toString();
    }

    private static final class LineBox {
        final String text;
        final int left;
        final int right;
        final double centerY;
        final double height;

        LineBox(String text, Rect box) {
            this.text = text;
            this.left = box.left;
            this.right = box.right;
            this.centerY = (box.top + box.bottom) * 0.5;
            this.height = Math.max(1, box.bottom - box.top);
        }
    }

    private static final class VisualRow {
        final List<LineBox> items = new ArrayList<>();
        double avgCenterY;
        double avgHeight;

        VisualRow(LineBox first) {
            items.add(first);
            avgCenterY = first.centerY;
            avgHeight = first.height;
        }

        boolean overlapsHorizontally(LineBox candidate) {
            for (LineBox existing : items) {
                int overlap = Math.min(existing.right, candidate.right) - Math.max(existing.left, candidate.left);
                int minWidth = Math.max(1, Math.min(existing.right - existing.left, candidate.right - candidate.left));
                if (overlap > minWidth * 0.35) {
                    return true;
                }
            }
            return false;
        }

        void add(LineBox entry) {
            int n = items.size();
            items.add(entry);
            avgCenterY = (avgCenterY * n + entry.centerY) / (n + 1);
            avgHeight = (avgHeight * n + entry.height) / (n + 1);
        }
    }

    private static int readExifOrientationFromFile(String path) {
        try {
            ExifInterface exif = new ExifInterface(path);
            return exif.getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL);
        } catch (Exception ignored) {
            return ExifInterface.ORIENTATION_NORMAL;
        }
    }

    private static int readExifOrientationFromUri(ContentResolver resolver, Uri uri) {
        try (InputStream is = resolver.openInputStream(uri)) {
            if (is == null) return ExifInterface.ORIENTATION_NORMAL;
            ExifInterface exif = new ExifInterface(is);
            return exif.getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL);
        } catch (Exception ignored) {
            return ExifInterface.ORIENTATION_NORMAL;
        }
    }

    private static int computeInSampleSize(int width, int height, int maxDim) {
        int inSampleSize = 1;
        int longest = Math.max(width, height);
        while ((longest / inSampleSize) > maxDim * 1.4) {
            inSampleSize *= 2;
        }
        return inSampleSize;
    }

    private static Bitmap decodeScaledBitmapFromFile(String path, int maxDim) {
        BitmapFactory.Options bounds = new BitmapFactory.Options();
        bounds.inJustDecodeBounds = true;
        BitmapFactory.decodeFile(path, bounds);
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null;

        BitmapFactory.Options opts = new BitmapFactory.Options();
        opts.inSampleSize = computeInSampleSize(bounds.outWidth, bounds.outHeight, maxDim);
        opts.inPreferredConfig = Bitmap.Config.ARGB_8888;
        return BitmapFactory.decodeFile(path, opts);
    }

    private static Bitmap decodeScaledBitmapFromUri(ContentResolver resolver, Uri uri, int maxDim) throws Exception {
        BitmapFactory.Options bounds = new BitmapFactory.Options();
        bounds.inJustDecodeBounds = true;
        try (InputStream is = resolver.openInputStream(uri)) {
            if (is == null) return null;
            BitmapFactory.decodeStream(is, null, bounds);
        }
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null;

        BitmapFactory.Options opts = new BitmapFactory.Options();
        opts.inSampleSize = computeInSampleSize(bounds.outWidth, bounds.outHeight, maxDim);
        opts.inPreferredConfig = Bitmap.Config.ARGB_8888;
        try (InputStream is = resolver.openInputStream(uri)) {
            if (is == null) return null;
            return BitmapFactory.decodeStream(is, null, opts);
        }
    }

    private static Bitmap decodeScaledBitmapFromBytes(byte[] bytes, int maxDim) {
        BitmapFactory.Options bounds = new BitmapFactory.Options();
        bounds.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(bytes, 0, bytes.length, bounds);
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null;

        BitmapFactory.Options opts = new BitmapFactory.Options();
        opts.inSampleSize = computeInSampleSize(bounds.outWidth, bounds.outHeight, maxDim);
        opts.inPreferredConfig = Bitmap.Config.ARGB_8888;
        return BitmapFactory.decodeByteArray(bytes, 0, bytes.length, opts);
    }

    private static Bitmap applyExifRotation(Bitmap source, int orientation) {
        Matrix matrix = new Matrix();
        switch (orientation) {
            case ExifInterface.ORIENTATION_ROTATE_90:
                matrix.postRotate(90);
                break;
            case ExifInterface.ORIENTATION_ROTATE_180:
                matrix.postRotate(180);
                break;
            case ExifInterface.ORIENTATION_ROTATE_270:
                matrix.postRotate(270);
                break;
            case ExifInterface.ORIENTATION_FLIP_HORIZONTAL:
                matrix.preScale(-1, 1);
                break;
            case ExifInterface.ORIENTATION_FLIP_VERTICAL:
                matrix.preScale(1, -1);
                break;
            case ExifInterface.ORIENTATION_TRANSPOSE:
                matrix.preScale(-1, 1);
                matrix.postRotate(270);
                break;
            case ExifInterface.ORIENTATION_TRANSVERSE:
                matrix.preScale(-1, 1);
                matrix.postRotate(90);
                break;
            default:
                return source;
        }
        try {
            Bitmap rotated = Bitmap.createBitmap(
                source,
                0,
                0,
                source.getWidth(),
                source.getHeight(),
                matrix,
                true
            );
            if (rotated != source) {
                source.recycle();
            }
            return rotated;
        } catch (OutOfMemoryError ignored) {
            return source;
        }
    }

    private static String encodePreviewDataUrl(Bitmap bitmap) {
        try {
            int w = bitmap.getWidth();
            int h = bitmap.getHeight();
            float scale = Math.min(1f, (float) MAX_PREVIEW_DIMENSION / Math.max(1, Math.max(w, h)));
            int pw = Math.max(1, Math.round(w * scale));
            int ph = Math.max(1, Math.round(h * scale));
            Bitmap thumb = scale < 1f ? Bitmap.createScaledBitmap(bitmap, pw, ph, true) : bitmap;
            ByteArrayOutputStream baos = new ByteArrayOutputStream();
            thumb.compress(Bitmap.CompressFormat.JPEG, 78, baos);
            if (thumb != bitmap) {
                thumb.recycle();
            }
            String b64 = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP);
            return "data:image/jpeg;base64," + b64;
        } catch (Exception ignored) {
            return "";
        }
    }

    private void cleanupPendingCaptureFile() {
        safeDelete(pendingCaptureFile);
        pendingCaptureFile = null;
    }

    private static void safeDelete(File file) {
        if (file != null && file.exists()) {
            //noinspection ResultOfMethodCallIgnored
            file.delete();
        }
    }

    private static void resolveStatus(
        PluginCall call,
        String status,
        String text,
        String previewDataUrl,
        String message
    ) {
        JSObject res = new JSObject();
        res.put("status", status);
        res.put("text", text);
        res.put("previewDataUrl", previewDataUrl);
        res.put("engine", "mlkit-android");
        if (message != null && !message.isEmpty()) {
            res.put("message", message);
        }
        call.resolve(res);
    }
}

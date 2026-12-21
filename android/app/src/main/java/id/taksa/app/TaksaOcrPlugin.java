package id.taksa.app;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;

/**
 * Local-only on-device receipt OCR powered by Google ML Kit Text Recognition (bundled model).
 * Runs completely offline without sending receipt photos to any cloud server.
 */
@CapacitorPlugin(name = "TaksaOcr")
public class TaksaOcrPlugin extends Plugin {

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
            bitmap = BitmapFactory.decodeByteArray(decoded, 0, decoded.length);
            if (bitmap == null) {
                call.reject("Gambar struk tidak dapat didekode.");
                return;
            }
        } catch (Exception ex) {
            call.reject("Format gambar struk tidak valid: " + ex.getMessage());
            return;
        }

        final TextRecognizer recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
        InputImage image = InputImage.fromBitmap(bitmap, 0);

        recognizer
            .process(image)
            .addOnSuccessListener(visionText -> {
                JSObject res = new JSObject();
                res.put("text", visionText != null ? visionText.getText() : "");
                res.put("engine", "mlkit-android");
                call.resolve(res);
            })
            .addOnFailureListener(ex ->
                call.reject("Gagal membaca teks struk dengan ML Kit: " + ex.getMessage())
            )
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
}

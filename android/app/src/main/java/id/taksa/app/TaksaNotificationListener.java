package id.taksa.app;

import android.app.Notification;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

/**
 * Local-only, opt-in NotificationListenerService for Indonesian banking and e-wallet apps.
 * Disabled by default; ignores non-allowlisted apps and strictly drops OTP/PIN/security messages.
 */
public class TaksaNotificationListener extends NotificationListenerService {

    private static final Set<String> ALLOWED_PACKAGES = Collections.unmodifiableSet(
        new HashSet<>(
            Arrays.asList(
                "com.bca",
                "com.bca.mybca.omni.android",
                "id.bmri.livin",
                "id.co.bri.brimo",
                "id.bni.wondr",
                "src.com.bni",
                "com.gojek.app",
                "com.gojek.gopay",
                "ovo.id",
                "id.dana",
                "id.co.bankbkemobile.digitalbank",
                "com.jago.digitalBanking",
                "com.bcadigital.blu",
                "com.btpn.dc",
                "com.shopee.id",
                "com.telkom.mwallet",
                "com.allo.bank",
                "id.co.cimbniaga.mobile.android",
                "com.bsm.activity2",
                "id.co.bankbsi.byond",
                "id.co.superbank.app",
                "id.co.bankraya.raya"
            )
        )
    );

    private static final String[] BLOCKED_SENSITIVE_KEYWORDS = new String[] {
        "otp",
        "kode verifikasi",
        "verification code",
        "kode rahasia",
        "rahasia",
        "pin",
        "mpin",
        "password",
        "kata sandi",
        "passcode",
        "token",
        "kode akses",
        "jangan berikan",
        "do not share",
        "kode masuk",
        "login code",
        "cvv",
        "cvc"
    };

    private static final String[] TRANSACTION_HINT_KEYWORDS = new String[] {
        "rp",
        "idr",
        "debit",
        "kredit",
        "credit",
        "transfer",
        "bayar",
        "pembayaran",
        "qris",
        "masuk",
        "keluar",
        "terima",
        "diterima",
        "berhasil",
        "top up",
        "topup",
        "tarik",
        "belanja",
        "transaksi",
        "mutasi"
    };

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        if (sbn == null) return;
        if (!TaksaNotifPlugin.isCaptureEnabled(this)) return;

        String packageName = sbn.getPackageName();
        if (packageName == null || !ALLOWED_PACKAGES.contains(packageName)) {
            return;
        }

        Notification notification = sbn.getNotification();
        if (notification == null) return;

        int flags = notification.flags;
        if ((flags & Notification.FLAG_ONGOING_EVENT) != 0
            || (flags & Notification.FLAG_GROUP_SUMMARY) != 0) {
            return;
        }

        Bundle extras = notification.extras;
        if (extras == null) return;

        String title = charSeqToString(extras.getCharSequence(Notification.EXTRA_TITLE));
        String bigText = charSeqToString(extras.getCharSequence(Notification.EXTRA_BIG_TEXT));
        String shortText = charSeqToString(extras.getCharSequence(Notification.EXTRA_TEXT));
        String body = !bigText.isEmpty() ? bigText : shortText;

        if (title.isEmpty() && body.isEmpty()) return;

        String combinedLower = (title + " " + body).toLowerCase(Locale.ROOT);
        if (containsAny(combinedLower, BLOCKED_SENSITIVE_KEYWORDS)) {
            return;
        }
        if (!containsDigit(combinedLower) || !containsAny(combinedLower, TRANSACTION_HINT_KEYWORDS)) {
            return;
        }

        String appLabel = resolveAppLabel(packageName);
        long postTime = sbn.getPostTime() > 0 ? sbn.getPostTime() : System.currentTimeMillis();
        TaksaNotifPlugin.recordBankNotification(this, packageName, appLabel, title, body, postTime);
    }

    private String resolveAppLabel(String packageName) {
        try {
            PackageManager pm = getPackageManager();
            ApplicationInfo info = pm.getApplicationInfo(packageName, 0);
            CharSequence label = pm.getApplicationLabel(info);
            if (label != null && label.length() > 0) {
                return label.toString();
            }
        } catch (Exception ignored) {
            // Fall back to package name.
        }
        return packageName;
    }

    private static String charSeqToString(CharSequence value) {
        return value == null ? "" : value.toString().trim();
    }

    private static boolean containsAny(String haystackLower, String[] needles) {
        for (String needle : needles) {
            if (haystackLower.contains(needle)) {
                return true;
            }
        }
        return false;
    }

    private static boolean containsDigit(String text) {
        for (int i = 0; i < text.length(); i++) {
            if (Character.isDigit(text.charAt(i))) {
                return true;
            }
        }
        return false;
    }
}

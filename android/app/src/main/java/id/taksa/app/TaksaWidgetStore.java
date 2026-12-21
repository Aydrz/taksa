package id.taksa.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.view.View;
import android.widget.RemoteViews;

/**
 * Shared local-only SharedPreferences snapshot store and RemoteViews renderer
 * for Taksa Android Home Screen Widgets (4x2 Summary & 4x1 Quick Bar).
 */
public final class TaksaWidgetStore {

    static final String PREFS_NAME = "taksa_widget_prefs";
    static final String KEY_BOOK_NAME = "book_name";
    static final String KEY_CYCLE_LABEL = "cycle_label";
    static final String KEY_BALANCE_TEXT = "balance_text";
    static final String KEY_MASKED_BALANCE_TEXT = "masked_balance_text";
    static final String KEY_INCOME_TEXT = "income_text";
    static final String KEY_EXPENSE_TEXT = "expense_text";
    static final String KEY_DAILY_SAFE_TEXT = "daily_safe_text";
    static final String KEY_PRIVACY_MASKED = "privacy_masked";
    static final String KEY_HAS_DATA = "has_data";

    static final String ACTION_TOGGLE_PRIVACY = "id.taksa.app.ACTION_WIDGET_TOGGLE_PRIVACY";

    private static final int REQ_OPEN_HOME = 7100;
    private static final int REQ_ACTION_EXPENSE = 7101;
    private static final int REQ_ACTION_VOICE = 7102;
    private static final int REQ_ACTION_SCAN = 7103;
    private static final int REQ_ACTION_TRANSFER = 7104;
    private static final int REQ_TOGGLE_PRIVACY = 7105;

    private TaksaWidgetStore() {}

    public static void saveSnapshot(
        Context context,
        String bookName,
        String cycleLabel,
        String balanceText,
        String maskedBalanceText,
        String incomeText,
        String expenseText,
        String dailySafeText,
        boolean privacyMasked
    ) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit()
            .putString(KEY_BOOK_NAME, nonEmpty(bookName, "Buku Pribadi"))
            .putString(KEY_CYCLE_LABEL, nonEmpty(cycleLabel, "Bulan ini"))
            .putString(KEY_BALANCE_TEXT, nonEmpty(balanceText, "Rp 0"))
            .putString(KEY_MASKED_BALANCE_TEXT, nonEmpty(maskedBalanceText, "Rp \u2022\u2022\u2022\u2022\u2022\u2022"))
            .putString(KEY_INCOME_TEXT, nonEmpty(incomeText, "Rp 0"))
            .putString(KEY_EXPENSE_TEXT, nonEmpty(expenseText, "Rp 0"))
            .putString(KEY_DAILY_SAFE_TEXT, dailySafeText != null ? dailySafeText.trim() : "")
            .putBoolean(KEY_PRIVACY_MASKED, privacyMasked)
            .putBoolean(KEY_HAS_DATA, true)
            .apply();

        refreshAllWidgets(context);
    }

    public static void togglePrivacyMask(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        boolean current = prefs.getBoolean(KEY_PRIVACY_MASKED, false);
        prefs.edit().putBoolean(KEY_PRIVACY_MASKED, !current).apply();
        refreshAllWidgets(context);
    }

    public static void refreshAllWidgets(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        if (manager == null) return;

        ComponentName summaryComponent = new ComponentName(context, TaksaSummaryWidgetProvider.class);
        int[] summaryIds = manager.getAppWidgetIds(summaryComponent);
        if (summaryIds != null && summaryIds.length > 0) {
            for (int id : summaryIds) {
                manager.updateAppWidget(id, buildSummaryViews(context));
            }
        }

        ComponentName quickBarComponent = new ComponentName(context, TaksaQuickBarWidgetProvider.class);
        int[] quickBarIds = manager.getAppWidgetIds(quickBarComponent);
        if (quickBarIds != null && quickBarIds.length > 0) {
            for (int id : quickBarIds) {
                manager.updateAppWidget(id, buildQuickBarViews(context));
            }
        }
    }

    public static RemoteViews buildSummaryViews(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String bookName = prefs.getString(KEY_BOOK_NAME, "Buku Pribadi");
        String cycleLabel = prefs.getString(KEY_CYCLE_LABEL, "Bulan ini");
        String balanceText = prefs.getString(KEY_BALANCE_TEXT, "Rp 0");
        String maskedBalanceText = prefs.getString(KEY_MASKED_BALANCE_TEXT, "Rp \u2022\u2022\u2022\u2022\u2022\u2022");
        String incomeText = prefs.getString(KEY_INCOME_TEXT, "Rp 0");
        String expenseText = prefs.getString(KEY_EXPENSE_TEXT, "Rp 0");
        String dailySafeText = prefs.getString(KEY_DAILY_SAFE_TEXT, "");
        boolean masked = prefs.getBoolean(KEY_PRIVACY_MASKED, false);

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_taksa_summary);
        views.setTextViewText(R.id.tv_widget_book, bookName);
        views.setTextViewText(R.id.tv_widget_period, cycleLabel);
        views.setTextViewText(R.id.tv_widget_balance, masked ? maskedBalanceText : balanceText);
        views.setTextViewText(R.id.tv_widget_income, masked ? "Masuk \u2022\u2022\u2022" : "Masuk " + incomeText);
        views.setTextViewText(R.id.tv_widget_expense, masked ? "Keluar \u2022\u2022\u2022" : "Keluar " + expenseText);
        views.setImageViewResource(
            R.id.btn_widget_privacy,
            masked ? R.drawable.ic_widget_eye_off : R.drawable.ic_widget_eye_on
        );

        if (!masked && dailySafeText != null && !dailySafeText.isEmpty()) {
            views.setTextViewText(R.id.tv_widget_safe_daily, dailySafeText);
            views.setViewVisibility(R.id.tv_widget_safe_daily, View.VISIBLE);
        } else {
            views.setViewVisibility(R.id.tv_widget_safe_daily, View.GONE);
        }

        PendingIntent openHomePi = createOpenAppPendingIntent(context);
        views.setOnClickPendingIntent(R.id.btn_widget_open_app, openHomePi);
        views.setOnClickPendingIntent(R.id.btn_widget_balance_area, openHomePi);
        views.setOnClickPendingIntent(R.id.btn_widget_privacy, createTogglePrivacyPendingIntent(context));

        views.setOnClickPendingIntent(
            R.id.btn_widget_expense,
            createActionPendingIntent(context, "expense", REQ_ACTION_EXPENSE)
        );
        views.setOnClickPendingIntent(
            R.id.btn_widget_voice,
            createActionPendingIntent(context, "quick-voice", REQ_ACTION_VOICE)
        );
        views.setOnClickPendingIntent(
            R.id.btn_widget_scan,
            createActionPendingIntent(context, "scan-receipt", REQ_ACTION_SCAN)
        );
        views.setOnClickPendingIntent(
            R.id.btn_widget_transfer,
            createActionPendingIntent(context, "transfer", REQ_ACTION_TRANSFER)
        );

        return views;
    }

    public static RemoteViews buildQuickBarViews(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String bookName = prefs.getString(KEY_BOOK_NAME, "Taksa");
        String balanceText = prefs.getString(KEY_BALANCE_TEXT, "Catat Cepat");
        boolean hasData = prefs.getBoolean(KEY_HAS_DATA, false);
        boolean masked = prefs.getBoolean(KEY_PRIVACY_MASKED, false);

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_taksa_quick_bar);
        views.setTextViewText(R.id.tv_quickbar_title, hasData ? bookName : "Taksa");
        views.setTextViewText(
            R.id.tv_quickbar_subtitle,
            !hasData ? "Catat Cepat" : (masked ? "Saldo tersembunyi" : balanceText)
        );

        views.setOnClickPendingIntent(R.id.btn_quickbar_open, createOpenAppPendingIntent(context));
        views.setOnClickPendingIntent(
            R.id.btn_quickbar_expense,
            createActionPendingIntent(context, "expense", REQ_ACTION_EXPENSE + 20)
        );
        views.setOnClickPendingIntent(
            R.id.btn_quickbar_voice,
            createActionPendingIntent(context, "quick-voice", REQ_ACTION_VOICE + 20)
        );
        views.setOnClickPendingIntent(
            R.id.btn_quickbar_scan,
            createActionPendingIntent(context, "scan-receipt", REQ_ACTION_SCAN + 20)
        );
        views.setOnClickPendingIntent(
            R.id.btn_quickbar_transfer,
            createActionPendingIntent(context, "transfer", REQ_ACTION_TRANSFER + 20)
        );

        return views;
    }

    public static boolean isPinWidgetSupported(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            return false;
        }
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        return manager != null && manager.isRequestPinAppWidgetSupported();
    }

    public static boolean requestPinWidget(Context context, String kind) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            return false;
        }
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        if (manager == null || !manager.isRequestPinAppWidgetSupported()) {
            return false;
        }
        Class<?> providerClass = "quickbar".equalsIgnoreCase(kind)
            ? TaksaQuickBarWidgetProvider.class
            : TaksaSummaryWidgetProvider.class;
        ComponentName provider = new ComponentName(context, providerClass);
        return manager.requestPinAppWidget(provider, null, null);
    }

    private static PendingIntent createOpenAppPendingIntent(Context context) {
        Intent intent = new Intent(context, MainActivity.class);
        intent.setAction(Intent.ACTION_MAIN);
        intent.addCategory(Intent.CATEGORY_LAUNCHER);
        intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(
            context,
            REQ_OPEN_HOME,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private static PendingIntent createActionPendingIntent(Context context, String actionName, int requestCode) {
        Intent intent = new Intent(context, MainActivity.class);
        intent.setAction(Intent.ACTION_VIEW);
        intent.setData(Uri.parse("taksa://action/" + actionName));
        intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private static PendingIntent createTogglePrivacyPendingIntent(Context context) {
        Intent intent = new Intent(context, TaksaSummaryWidgetProvider.class);
        intent.setAction(ACTION_TOGGLE_PRIVACY);
        return PendingIntent.getBroadcast(
            context,
            REQ_TOGGLE_PRIVACY,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private static String nonEmpty(String value, String fallback) {
        return (value != null && !value.trim().isEmpty()) ? value.trim() : fallback;
    }
}

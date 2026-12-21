package id.taksa.app;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;

/**
 * Compact 4x1 Android Home Screen Widget for one-tap expense, voice, receipt scan, and transfer.
 */
public class TaksaQuickBarWidgetProvider extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        if (appWidgetIds == null) return;
        for (int widgetId : appWidgetIds) {
            appWidgetManager.updateAppWidget(widgetId, TaksaWidgetStore.buildQuickBarViews(context));
        }
    }
}

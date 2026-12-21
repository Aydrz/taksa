package id.taksa.app;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;

/**
 * 4x2 Android Home Screen Widget displaying active book balance, monthly cashflow,
 * privacy eye toggle, and 4 one-tap quick actions.
 */
public class TaksaSummaryWidgetProvider extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        if (appWidgetIds == null) return;
        for (int widgetId : appWidgetIds) {
            appWidgetManager.updateAppWidget(widgetId, TaksaWidgetStore.buildSummaryViews(context));
        }
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (intent != null && TaksaWidgetStore.ACTION_TOGGLE_PRIVACY.equals(intent.getAction())) {
            TaksaWidgetStore.togglePrivacyMask(context);
        }
    }
}

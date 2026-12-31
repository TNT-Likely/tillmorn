package expo.modules.zfalarm

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.res.Configuration
import android.graphics.Color
import android.os.Bundle
import android.view.View
import android.widget.RemoteViews
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.roundToInt

class ZfPlanWidget : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, appWidgetIds: IntArray) {
    for (id in appWidgetIds) manager.updateAppWidget(id, views(context, id))
  }

  override fun onAppWidgetOptionsChanged(
    context: Context,
    appWidgetManager: AppWidgetManager,
    appWidgetId: Int,
    newOptions: Bundle,
  ) {
    appWidgetManager.updateAppWidget(appWidgetId, views(context, appWidgetId))
  }

  companion object {
    private const val PREFS = "zf_widget"
    private const val ITEMS_KEY = "items"

    private data class WidgetPlan(
      val items: JSONArray,
      val days: JSONArray,
      val accent: String,
    )

    fun updatePlan(context: Context, json: String) {
      context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(ITEMS_KEY, json).apply()
      refresh(context)
    }

    fun refresh(context: Context) {
      val manager = AppWidgetManager.getInstance(context)
      val provider = ComponentName(context, ZfPlanWidget::class.java)
      manager.getAppWidgetIds(provider).forEach { id ->
        manager.updateAppWidget(id, views(context, id))
      }
    }

    private fun readPlan(context: Context): WidgetPlan {
      val raw = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(ITEMS_KEY, "[]") ?: "[]"
      val objectPayload = runCatching { JSONObject(raw) }.getOrNull()
      if (objectPayload != null) {
        return WidgetPlan(
          items = objectPayload.optJSONArray("items") ?: JSONArray(),
          days = objectPayload.optJSONArray("days") ?: JSONArray(),
          accent = objectPayload.optString("accent", "#1677FF"),
        )
      }
      return WidgetPlan(
        items = runCatching { JSONArray(raw) }.getOrElse { JSONArray() },
        days = JSONArray(),
        accent = "#1677FF",
      )
    }

    /** Exact sRGB mix: first * weight + second * (1 - weight) */
    private fun mixColor(first: Int, second: Int, weight: Float): Int {
      val w = weight.coerceIn(0f, 1f)
      val inv = 1f - w
      val r = (Color.red(first) * w + Color.red(second) * inv).roundToInt().coerceIn(0, 255)
      val g = (Color.green(first) * w + Color.green(second) * inv).roundToInt().coerceIn(0, 255)
      val b = (Color.blue(first) * w + Color.blue(second) * inv).roundToInt().coerceIn(0, 255)
      return Color.rgb(r, g, b)
    }

    private fun withAlpha(color: Int, alpha: Float): Int =
      Color.argb((alpha.coerceIn(0f, 1f) * 255f).roundToInt(), Color.red(color), Color.green(color), Color.blue(color))

    private fun isNightMode(context: Context): Boolean =
      (context.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES

    private fun views(context: Context, appWidgetId: Int): RemoteViews {
      val plan = readPlan(context)
      val items = plan.items
      val now = System.currentTimeMillis()
      val next = (0 until items.length()).asSequence()
        .mapNotNull { index -> items.optJSONObject(index) }
        .firstOrNull { it.optLong("epochMs", 0L) > now }
      val timestamp = next?.optLong("epochMs")
      val time = timestamp?.let { ZfAlarmDisplay.time(context, it) } ?: "—"
      val date = timestamp?.let { ZfAlarmDisplay.format(context, it, "MMMdE") }.orEmpty()
      val title = next?.optString("title").orEmpty().ifBlank { context.getString(R.string.zf_widget_empty) }
      val caption = context.getString(R.string.zf_widget_caption)
      val options = AppWidgetManager.getInstance(context).getAppWidgetOptions(appWidgetId)
      val minWidth = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0)
      val compact = minWidth in 1..179
      val summary = buildSummary(context, plan.days)

      // v17 theme tokens derived from accent
      val accent = runCatching { Color.parseColor(plan.accent) }.getOrDefault(Color.rgb(22, 119, 255))
      val dark = isNightMode(context)
      val cardColor = if (dark) mixColor(accent, Color.rgb(33, 25, 20), 0.08f) else Color.rgb(255, 252, 248)
      val ink = if (dark) Color.rgb(247, 237, 228) else mixColor(accent, Color.rgb(46, 33, 26), 0.14f)
      val ink2 = withAlpha(ink, 0.62f)
      val deep = if (dark) mixColor(accent, Color.rgb(255, 233, 214), 0.50f) else mixColor(accent, Color.rgb(43, 20, 10), 0.62f)
      val clockColor = if (dark) mixColor(accent, Color.WHITE, 0.72f) else accent
      val dividerColor = withAlpha(accent, if (dark) 0.20f else 0.14f)

      val showSummary = !compact && summary.isNotBlank()
      val headerText = if (compact && date.isNotBlank()) date else caption

      return RemoteViews(context.packageName, R.layout.zf_widget).apply {
        setInt(R.id.zf_widget_bg, "setColorFilter", cardColor)
        setInt(R.id.zf_widget_divider, "setBackgroundColor", dividerColor)

        setTextViewText(R.id.zf_widget_caption, headerText)
        setTextViewText(R.id.zf_widget_date, date)
        setTextViewText(R.id.zf_widget_time, time)
        setTextViewText(R.id.zf_widget_title, title)
        setTextViewText(R.id.zf_widget_summary, summary)

        setTextColor(R.id.zf_widget_caption, deep)
        setTextColor(R.id.zf_widget_date, ink2)
        setTextColor(R.id.zf_widget_time, clockColor)
        setTextColor(R.id.zf_widget_title, if (next != null) ink else ink2)
        setTextColor(R.id.zf_widget_summary, deep)

        setViewVisibility(R.id.zf_widget_date, if (compact || date.isBlank()) View.GONE else View.VISIBLE)
        setViewVisibility(R.id.zf_widget_divider, if (showSummary) View.VISIBLE else View.GONE)
        setViewVisibility(R.id.zf_widget_summary, if (showSummary) View.VISIBLE else View.GONE)

        setContentDescription(
          R.id.zf_widget_root,
          if (next != null) context.getString(R.string.zf_widget_accessibility, caption, date, time, title) else title,
        )
        context.packageManager.getLaunchIntentForPackage(context.packageName)?.let { launch ->
          val tap = PendingIntent.getActivity(
            context, 43, launch,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
          )
          setOnClickPendingIntent(R.id.zf_widget_root, tap)
        }
      }
    }

    private fun buildSummary(context: Context, days: JSONArray): String {
      if (days.length() == 0) return ""
      val dayObjects = (0 until days.length()).mapNotNull { days.optJSONObject(it) }
      if (dayObjects.isEmpty()) return ""

      val anyRing = dayObjects.any { it.optBoolean("ring", false) }
      if (!anyRing) return context.getString(R.string.zf_widget_no_days)

      // Prefer enriched v17 7-day rhythm strip when shortLabel & dayNumber are present
      val week = dayObjects.take(7)
      val hasRhythm = week.all { it.optString("shortLabel").isNotBlank() && it.optInt("dayNumber", 0) > 0 }
      if (hasRhythm) {
        val compactChars = week.all { it.optString("shortLabel").length <= 1 }
        return if (compactChars) {
          week.joinToString("  ") { d -> "${d.optInt("dayNumber")}${d.optString("shortLabel")}" }
        } else {
          week.joinToString(" · ") { d ->
            val mark = if (d.optBoolean("ring", false)) d.optString("shortLabel") else "–"
            "${d.optInt("dayNumber")}$mark"
          }
        }
      }

      // Backward-compatible fallback for older payloads without shortLabel/dayNumber
      val upcoming = dayObjects
        .filter { it.optBoolean("ring", false) }
        .take(3)
        .map { day ->
          val label = day.optString("weekday").ifBlank { day.optString("label") }
          val count = day.optInt("count", 0)
          if (count > 0) "$label $count" else label
        }
      val remaining = dayObjects.count { it.optBoolean("ring", false) } - upcoming.size
      val suffix = if (remaining <= 0) "" else "  ·  ${context.getString(R.string.zf_widget_more, remaining)}"
      return upcoming.joinToString("  ·  ") + suffix
    }
  }
}

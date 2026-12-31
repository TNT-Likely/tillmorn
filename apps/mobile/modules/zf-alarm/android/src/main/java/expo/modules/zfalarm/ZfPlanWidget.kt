package expo.modules.zfalarm

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.os.SystemClock
import android.view.View
import android.widget.RemoteViews
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import kotlin.math.roundToInt

open class ZfPlanWidget : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, appWidgetIds: IntArray) {
    updateWidgets(context, manager, appWidgetIds, layouts.getValue(javaClass), readPlan(context))
  }

  override fun onAppWidgetOptionsChanged(
    context: Context,
    appWidgetManager: AppWidgetManager,
    appWidgetId: Int,
    newOptions: Bundle,
  ) {
    onUpdate(context, appWidgetManager, intArrayOf(appWidgetId))
  }

  companion object {
    private const val PREFS = "zf_widget"
    private const val ITEMS_KEY = "items"
    private val layouts = mapOf(
      ZfPlanWidget::class.java to R.layout.zf_widget,
      ZfRhythmWidget::class.java to R.layout.zf_widget_rhythm,
      ZfWideWidget::class.java to R.layout.zf_widget_wide,
      ZfCapsuleWidget::class.java to R.layout.zf_widget_capsule,
    )

    private data class WidgetPlan(
      val items: JSONArray,
      val days: JSONArray,
      val accent: String?,
    )

    fun updatePlan(context: Context, json: String) {
      context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(ITEMS_KEY, json).apply()
      refresh(context)
    }

    fun refresh(context: Context) {
      val manager = AppWidgetManager.getInstance(context)
      val plan = readPlan(context)
      for ((receiver, layout) in layouts) {
        val ids = manager.getAppWidgetIds(ComponentName(context, receiver))
        updateWidgets(context, manager, ids, layout, plan)
      }
    }

    private fun updateWidgets(
      context: Context,
      manager: AppWidgetManager,
      ids: IntArray,
      layout: Int,
      plan: WidgetPlan,
    ) {
      for (id in ids) {
        manager.updateAppWidget(id, views(context, layout, plan))
      }
    }

    private fun readPlan(context: Context): WidgetPlan {
      val raw = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(ITEMS_KEY, "[]") ?: "[]"
      val objectPayload = runCatching { JSONObject(raw) }.getOrNull()
      if (objectPayload != null) {
        return WidgetPlan(
          items = objectPayload.optJSONArray("items") ?: JSONArray(),
          days = objectPayload.optJSONArray("days") ?: JSONArray(),
          accent = objectPayload.optString("accent").takeIf { it.isNotBlank() },
        )
      }
      return WidgetPlan(
        items = runCatching { JSONArray(raw) }.getOrElse { JSONArray() },
        days = JSONArray(),
        accent = null,
      )
    }

    fun savedAccent(context: Context): Int? = parseAccent(readPlan(context).accent)

    /** Only advertise a same-day alarm if it still exists in the native schedule. */
    fun followingAlarm(context: Context, group: String, epochMs: Long): Long? {
      if (group.isBlank()) return null
      val isoFormat = SimpleDateFormat("yyyy-MM-dd", Locale.ROOT)
      val date = isoFormat.format(Date(epochMs))
      val after = maxOf(epochMs, System.currentTimeMillis())
      val items = readPlan(context).items
      return (0 until items.length()).asSequence()
        .mapNotNull { items.optJSONObject(it) }
        .filter { it.optString("groupId") == group && it.optString("isoDate") == date }
        .mapNotNull { item ->
          val timeId = item.optString("timeId")
          val nextEpoch = item.optLong("epochMs")
          nextEpoch.takeIf {
            timeId.isNotBlank() && it > after && ZfAlarmSchedule.isCurrent(context, "$group:$timeId:$date", it)
          }
        }
        .minOrNull()
    }

    private fun parseAccent(value: String?): Int? = value?.let {
      runCatching { Color.parseColor(it) }.getOrNull()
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

    private fun views(context: Context, layout: Int, plan: WidgetPlan): RemoteViews {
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
      val isoFormat = SimpleDateFormat("yyyy-MM-dd", Locale.ROOT)
      val eventDate = next?.let { item ->
        item.optString("isoDate").ifBlank { isoFormat.format(Date(item.optLong("epochMs"))) }
      }
      val calendar = Uri.parse("zhouerfuqi:///calendar").buildUpon()
      if (layout != R.layout.zf_widget_rhythm && eventDate != null) {
        calendar.appendQueryParameter("date", eventDate)
      }

      // v17 theme tokens derived from accent
      val accent = parseAccent(plan.accent) ?: Color.rgb(22, 119, 255)
      val dark = isNightMode(context)
      val cardColor = if (dark) mixColor(accent, Color.rgb(33, 25, 20), 0.08f) else Color.rgb(255, 252, 248)
      val ink = if (dark) Color.rgb(247, 237, 228) else mixColor(accent, Color.rgb(46, 33, 26), 0.14f)
      val ink2 = withAlpha(ink, 0.62f)
      val deep = if (dark) mixColor(accent, Color.rgb(255, 233, 214), 0.50f) else mixColor(accent, Color.rgb(43, 20, 10), 0.62f)
      val clockColor = if (dark) mixColor(accent, Color.WHITE, 0.72f) else accent
      val dividerColor = withAlpha(accent, if (dark) 0.20f else 0.14f)
      val accessibility = if (next != null) {
        context.getString(R.string.zf_widget_accessibility, caption, date, time, title)
      } else {
        title
      }

      return RemoteViews(context.packageName, layout).apply {
        if (layout == R.layout.zf_widget) {
          setImageViewBitmap(R.id.zf_widget_bg, nextAlarmWidgetBackground(accent, dark))
        } else {
          setInt(R.id.zf_widget_bg, "setColorFilter", cardColor)
        }

        if (layout == R.layout.zf_widget_wide || layout == R.layout.zf_widget_rhythm) {
          val today = isoFormat.format(Date(now))
          val week = (0 until plan.days.length()).asSequence()
            .mapNotNull { plan.days.optJSONObject(it) }
            .filter { it.optString("date") >= today }
            .take(7)
            .toList()
          val workDays = week.count { it.optBoolean("ring") }
          val rhythmCount = context.getString(R.string.zf_widget_rhythm_count, workDays, week.size - workDays)
          val hasWeek = week.isNotEmpty()
          setTextColor(R.id.zf_widget_rhythm_caption, deep)
          setTextColor(R.id.zf_widget_plot_empty, ink2)
          setViewVisibility(R.id.zf_widget_plot_empty, if (hasWeek) View.GONE else View.VISIBLE)
          if (hasWeek) {
            val nextDate = timestamp?.let { isoFormat.format(Date(it)) }
            setImageViewBitmap(R.id.zf_widget_plot, renderWidgetRhythm(week, nextDate, clockColor, deep, ink2, dividerColor))
          }
          if (layout == R.layout.zf_widget_rhythm) {
            val heading = context.getString(R.string.zf_widget_rhythm_caption)
            val detail = if (hasWeek) {
              listOf(rhythmCount, describeWidgetRhythm(week)).joinToString(", ")
            } else {
              context.getString(R.string.zf_widget_no_days)
            }
            setTextViewText(R.id.zf_widget_rhythm_count, if (hasWeek) rhythmCount else "")
            setTextColor(R.id.zf_widget_rhythm_count, ink2)
            setContentDescription(R.id.zf_widget_root, context.getString(R.string.zf_widget_rhythm_accessibility, heading, detail))
          } else {
            setTextViewText(R.id.zf_widget_caption, date.ifBlank { caption })
            setTextColor(R.id.zf_widget_caption, deep)
            setTextColor(R.id.zf_widget_skip, deep)
            val skip = next?.let { skipIntent(context, it) }
            setViewVisibility(R.id.zf_widget_skip, if (skip == null) View.GONE else View.VISIBLE)
            if (skip != null) setOnClickPendingIntent(R.id.zf_widget_skip, skip)
            val description = if (hasWeek) "$accessibility, $rhythmCount, ${describeWidgetRhythm(week)}" else accessibility
            setContentDescription(R.id.zf_widget_root, description)
          }
        }

        if (layout != R.layout.zf_widget_rhythm) {
          setTextViewText(R.id.zf_widget_time, time)
          setTextViewText(R.id.zf_widget_title, title)
          setTextColor(R.id.zf_widget_time, clockColor)
          setTextColor(R.id.zf_widget_title, if (next != null) ink else ink2)
          if (layout != R.layout.zf_widget_wide) setContentDescription(R.id.zf_widget_root, accessibility)
        }

        if (layout == R.layout.zf_widget) {
          val relativeDate = eventDate?.let { relativeDate(context, isoFormat, now, it, date) }
          val shift = next?.optString("shiftName").orEmpty().ifBlank { title }
          val heading = relativeDate?.let { "$it · $shift" } ?: caption
          setTextViewText(R.id.zf_widget_caption, heading)
          setTextColor(R.id.zf_widget_caption, Color.WHITE)
          setTextColor(R.id.zf_widget_time, Color.WHITE)
          setTextColor(R.id.zf_widget_title, Color.WHITE)
          setTextColor(R.id.zf_widget_countdown, Color.WHITE)
          setViewVisibility(R.id.zf_widget_title, if (timestamp == null) View.VISIBLE else View.GONE)
          updateCountdown(R.id.zf_widget_countdown, now, timestamp, context.getString(R.string.zf_widget_countdown_format))
        }

        if (layout == R.layout.zf_widget_capsule) {
          setImageViewBitmap(R.id.zf_widget_capsule_badge, alarmCapsuleBadge(accent))
          setInt(R.id.zf_widget_capsule_chevron, "setColorFilter", ink2)
          setTextColor(R.id.zf_widget_date, ink2)
          updateCountdown(
            R.id.zf_widget_date, now, timestamp,
            context.getString(R.string.zf_widget_capsule_countdown_format, date, "%s"),
          )
        }

        open(context, calendar.build())?.let { setOnClickPendingIntent(R.id.zf_widget_root, it) }
      }
    }

    private fun relativeDate(
      context: Context,
      format: SimpleDateFormat,
      now: Long,
      date: String,
      fallback: String,
    ): String {
      val tomorrow = Calendar.getInstance().apply {
        timeInMillis = now
        add(Calendar.DAY_OF_YEAR, 1)
      }
      return when (date) {
        format.format(Date(now)) -> context.getString(R.string.zf_widget_today)
        format.format(tomorrow.time) -> context.getString(R.string.zf_widget_tomorrow)
        else -> fallback
      }
    }

    private fun RemoteViews.updateCountdown(viewId: Int, now: Long, timestamp: Long?, format: String) {
      val base = SystemClock.elapsedRealtime() + ((timestamp ?: now) - now)
      setChronometerCountDown(viewId, true)
      setChronometer(viewId, base, format, timestamp != null)
      setViewVisibility(viewId, if (timestamp == null) View.GONE else View.VISIBLE)
    }

    private fun open(context: Context, uri: Uri): PendingIntent? {
      val component = context.packageManager.getLaunchIntentForPackage(context.packageName)?.component ?: return null
      val intent = Intent(Intent.ACTION_VIEW, uri).setComponent(component).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      return PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_IMMUTABLE)
    }

    private fun skipIntent(context: Context, item: JSONObject): PendingIntent? {
      val group = item.optString("groupId")
      val alarm = item.optString("timeId")
      if (group.isBlank() || alarm.isBlank()) return null
      val uri = Uri.parse("zhouerfuqi:///").buildUpon()
        .appendQueryParameter("widgetSkip", item.optLong("epochMs").toString())
        // Expo Router decodes once during navigation and again in useLocalSearchParams.
        .appendQueryParameter("widgetGroup", Uri.encode(group))
        .appendQueryParameter("widgetAction", Uri.encode(alarm))
        .build()
      return open(context, uri)
    }
  }
}

class ZfRhythmWidget : ZfPlanWidget()
class ZfWideWidget : ZfPlanWidget()
class ZfCapsuleWidget : ZfPlanWidget()

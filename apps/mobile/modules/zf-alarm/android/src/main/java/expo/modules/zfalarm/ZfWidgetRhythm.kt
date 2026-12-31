package expo.modules.zfalarm

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Typeface
import org.json.JSONObject

internal fun renderWidgetRhythm(
  week: List<JSONObject>,
  nextDate: String?,
  accent: Int,
  labelColor: Int,
  subduedColor: Int,
  guideColor: Int,
): Bitmap {
  val width = 280
  val height = 132
  val dayWidth = width / 7f
  val firstHourY = 9f
  val lastHourY = 101f
  val labelsY = 125f
  val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
  val canvas = Canvas(bitmap)
  val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    textAlign = Paint.Align.CENTER
    textSize = 21f
    typeface = Typeface.create("sans-serif", Typeface.NORMAL)
  }

  paint.color = guideColor
  paint.strokeWidth = 1f
  for (hour in 6..18 step 6) {
    val y = firstHourY + (lastHourY - firstHourY) * hour / 24f
    canvas.drawLine(0f, y, width.toFloat(), y, paint)
  }

  for ((index, day) in week.withIndex()) {
    val x = dayWidth * (index + 0.5f)
    val rings = day.optBoolean("ring")
    val hour = day.optDouble("firstHour")
    val next = day.optString("date") == nextDate
    when {
      rings && hour.isFinite() -> {
        val y = firstHourY + (lastHourY - firstHourY) * hour.coerceIn(0.0, 24.0).toFloat() / 24f
        paint.color = accent
        if (next) {
          paint.style = Paint.Style.STROKE
          paint.strokeWidth = 2f
          canvas.drawCircle(x, y, 8f, paint)
          paint.style = Paint.Style.FILL
        }
        canvas.drawCircle(x, y, 4.5f, paint)
      }
      !rings -> {
        paint.color = subduedColor
        canvas.drawCircle(x, lastHourY, 2.5f, paint)
      }
    }
    paint.color = if (rings) labelColor else subduedColor
    val date = day.optInt("dayNumber")
    if (date > 0) canvas.drawText(date.toString(), x, labelsY, paint)
  }
  return bitmap
}

internal fun describeWidgetRhythm(week: List<JSONObject>): String =
  week.joinToString(", ") { day ->
    listOf(
      day.optString("label"),
      day.optString("shortLabel"),
      day.optJSONArray("times")?.optString(0).orEmpty(),
    ).filter { it.isNotBlank() }.joinToString(" ")
  }

package expo.modules.zfalarm

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ColorFilter
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PixelFormat
import android.graphics.RadialGradient
import android.graphics.Rect
import android.graphics.Shader
import android.graphics.drawable.Drawable
import androidx.core.graphics.ColorUtils

internal class AlarmDawnBackground(accent: Int) : Drawable() {
  private val base = Paint()
  private val glow = Paint(Paint.ANTI_ALIAS_FLAG)
  private val colors = intArrayOf(
    ColorUtils.blendARGB(accent, Color.rgb(18, 10, 20), 0.60f),
    ColorUtils.blendARGB(accent, Color.BLACK, 0.15f),
    accent,
    ColorUtils.blendARGB(accent, Color.rgb(255, 228, 204), 0.55f),
  )

  override fun onBoundsChange(bounds: Rect) {
    if (bounds.isEmpty) return
    base.shader = LinearGradient(
      0f, bounds.top.toFloat(), 0f, bounds.bottom.toFloat(),
      colors, floatArrayOf(0f, 0.42f, 0.68f, 1f), Shader.TileMode.CLAMP,
    )
    glow.shader = RadialGradient(
      bounds.exactCenterX(), bounds.top + bounds.height() * 0.55f,
      minOf(bounds.width() * 0.70f, bounds.height() * 0.66f),
      intArrayOf(0xFFFFFAF0.toInt(), 0xFFFFFAF0.toInt(), 0x99FFF0DC.toInt(), 0x29FFFFFF, Color.TRANSPARENT),
      floatArrayOf(0f, 0.12f, 0.20f, 0.34f, 0.62f),
      Shader.TileMode.CLAMP,
    )
  }

  override fun draw(canvas: Canvas) {
    canvas.drawRect(bounds, base)
    canvas.drawRect(bounds, glow)
  }

  override fun setAlpha(alpha: Int) {
    base.alpha = alpha
    glow.alpha = alpha
    invalidateSelf()
  }

  override fun setColorFilter(colorFilter: ColorFilter?) {
    base.colorFilter = colorFilter
    glow.colorFilter = colorFilter
    invalidateSelf()
  }

  @Deprecated("Deprecated in Android")
  override fun getOpacity(): Int = PixelFormat.TRANSLUCENT
}

/** Scales with the widget host and keeps the RemoteViews bitmap small. */
internal fun nextAlarmWidgetBackground(accent: Int, dark: Boolean): Bitmap {
  val size = 192
  val edge = size.toFloat()
  val ink = Color.rgb(27, 16, 32)
  val warm = Color.rgb(255, 228, 204)
  val colors = if (dark) {
    intArrayOf(
      ColorUtils.blendARGB(Color.rgb(29, 24, 20), accent, 0.12f),
      ColorUtils.blendARGB(Color.rgb(36, 28, 22), accent, 0.20f),
      ColorUtils.blendARGB(Color.rgb(42, 33, 28), accent, 0.28f),
    )
  } else {
    intArrayOf(
      ColorUtils.blendARGB(accent, ink, 0.24f),
      ColorUtils.blendARGB(accent, ink, 0.17f),
      ColorUtils.blendARGB(ColorUtils.blendARGB(accent, warm, 0.28f), ink, 0.25f),
    )
  }
  val bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
  val canvas = Canvas(bitmap)
  val paint = Paint(Paint.ANTI_ALIAS_FLAG)
  paint.shader = LinearGradient(0f, 0f, edge * 0.37f, edge, colors, floatArrayOf(0f, 0.42f, 1f), Shader.TileMode.CLAMP)
  canvas.drawRoundRect(0f, 0f, edge, edge, 25f, 25f, paint)

  val clip = Path().apply {
    addRoundRect(0f, 0f, edge, edge, 25f, 25f, Path.Direction.CW)
  }
  canvas.save()
  canvas.clipPath(clip)
  val x = edge * 0.97f
  val y = edge * 0.97f
  paint.shader = RadialGradient(x, y, edge * 0.58f, 0x19FFF2E1, Color.TRANSPARENT, Shader.TileMode.CLAMP)
  canvas.drawRect(0f, 0f, edge, edge, paint)
  paint.shader = null
  paint.style = Paint.Style.STROKE
  paint.strokeWidth = 1f
  for ((index, radius) in listOf(29f, 50f, 72f).withIndex()) {
    paint.color = ColorUtils.setAlphaComponent(Color.WHITE, 53 - index * 9)
    canvas.drawCircle(x, y, radius, paint)
  }
  paint.style = Paint.Style.FILL
  paint.color = ColorUtils.setAlphaComponent(Color.WHITE, 155)
  canvas.drawCircle(x - 36f, y - 35f, 2.1f, paint)
  canvas.restore()
  return bitmap
}

internal fun alarmCapsuleBadge(accent: Int): Bitmap {
  val bitmap = Bitmap.createBitmap(72, 72, Bitmap.Config.ARGB_8888)
  val dark = ColorUtils.blendARGB(accent, Color.rgb(27, 16, 32), 0.22f)
  val warm = ColorUtils.blendARGB(accent, Color.rgb(255, 228, 204), 0.24f)
  val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    shader = LinearGradient(0f, 0f, 72f, 72f, dark, warm, Shader.TileMode.CLAMP)
  }
  Canvas(bitmap).drawCircle(36f, 36f, 36f, paint)
  return bitmap
}

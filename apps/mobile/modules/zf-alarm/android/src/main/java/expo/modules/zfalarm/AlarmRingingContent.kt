package expo.modules.zfalarm

import android.content.Context
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.text.TextUtils
import android.util.TypedValue
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.accessibility.AccessibilityNodeInfo
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.graphics.Insets
import androidx.core.graphics.ColorUtils
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.widget.TextViewCompat

internal class AlarmRingingContent(
  context: Context,
  accent: Int,
  epochMs: Long,
  title: String,
  detail: String,
  onSnooze: () -> Unit,
  onStop: () -> Unit,
) : FrameLayout(context) {
  private val column = LinearLayout(context).apply {
    orientation = LinearLayout.VERTICAL
    gravity = Gravity.CENTER_HORIZONTAL
  }
  private var safeInsets = Insets.NONE
  private var compact = false
  private val clock = text(112f).apply {
    text = ZfAlarmDisplay.time(context, epochMs)
    typeface = Typeface.create("sans-serif-thin", Typeface.NORMAL)
    letterSpacing = -0.05f
    fontFeatureSettings = "tnum"
    includeFontPadding = false
    maxLines = 1
  }
  val alarmLabel = text(18f, bold = true).apply { text = title }

  init {
    background = AlarmDawnBackground(accent)
    layoutDirection = LAYOUT_DIRECTION_LTR
    addView(column, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT, Gravity.CENTER_HORIZONTAL))

    column.addView(View(context), LinearLayout.LayoutParams(1, 0, 0.28f))
    column.addView(text(15f, bold = true).apply {
      text = ZfAlarmDisplay.format(context, epochMs, "MMMMdEEEE")
      setTextColor(ColorUtils.setAlphaComponent(Color.WHITE, 218))
    }, row())
    column.addView(clock, row().apply { height = dp(120); topMargin = dp(5) })
    column.addView(alarmLabel, row().apply { topMargin = dp(5) })
    column.addView(text(13f).apply {
      text = detail
      setTextColor(ColorUtils.setAlphaComponent(Color.WHITE, 199))
    }, row().apply { topMargin = dp(4) })

    column.addView(View(context), LinearLayout.LayoutParams(1, 0, 1f))
    val snooze = text(15f, bold = true).apply {
      text = context.getString(R.string.zf_alarm_snooze)
      setSingleLine()
      setPadding(dp(24), 0, dp(24), 0)
      setCompoundDrawablesRelativeWithIntrinsicBounds(R.drawable.zf_alarm_moon, 0, 0, 0)
      compoundDrawablePadding = dp(8)
      background = RippleDrawable(
        ColorStateList.valueOf(0x28FFFFFF),
        glassPill(dp(25), Color.TRANSPARENT),
        null,
      )
      isFocusable = true
      accessibilityDelegate = object : View.AccessibilityDelegate() {
        override fun onInitializeAccessibilityNodeInfo(host: View, info: AccessibilityNodeInfo) {
          super.onInitializeAccessibilityNodeInfo(host, info)
          info.className = "android.widget.Button"
        }
      }
      setOnClickListener { onSnooze() }
    }
    column.addView(snooze, LinearLayout.LayoutParams(LayoutParams.WRAP_CONTENT, dp(50)))
    column.addView(AlarmStopSlider(context, accent, onStop), row().apply {
      height = dp(68)
      topMargin = dp(14)
    })
    sizeClock()

    ViewCompat.setOnApplyWindowInsetsListener(this) { _, insets ->
      val updated = insets.getInsets(
        WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.mandatorySystemGestures(),
      )
      if (updated != safeInsets) {
        safeInsets = updated
        requestLayout()
      }
      insets
    }
  }

  override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
    val width = MeasureSpec.getSize(widthMeasureSpec)
    val height = MeasureSpec.getSize(heightMeasureSpec)
    val isCompact = height in 1 until dp(520)
    if (compact != isCompact) {
      compact = isCompact
      clock.layoutParams.height = dp(if (compact) 68 else 120)
      sizeClock()
    }
    val centerMargin = ((width - dp(600)) / 2).coerceAtLeast(0)
    column.setPadding(
      dp(22) + maxOf(centerMargin, safeInsets.left),
      maxOf(safeInsets.top + dp(10), dp(if (compact) 10 else 24)),
      dp(22) + maxOf(centerMargin, safeInsets.right),
      maxOf(safeInsets.bottom + dp(10), dp(if (compact) 16 else 44)),
    )
    super.onMeasure(widthMeasureSpec, heightMeasureSpec)
  }

  private fun sizeClock() {
    TextViewCompat.setAutoSizeTextTypeUniformWithConfiguration(
      clock, 30, if (compact) 60 else 112, 1, TypedValue.COMPLEX_UNIT_SP,
    )
  }

  private fun text(size: Float, bold: Boolean = false) = TextView(context).apply {
    gravity = Gravity.CENTER
    textSize = size
    setTextColor(Color.WHITE)
    maxLines = 2
    ellipsize = TextUtils.TruncateAt.END
    if (bold) typeface = Typeface.DEFAULT_BOLD
  }

  private fun row() = LinearLayout.LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT)
}

private class AlarmStopSlider(
  context: Context,
  accent: Int,
  stop: () -> Unit,
) : FrameLayout(context) {
  private val label = TextView(context).apply {
    text = context.getString(R.string.zf_alarm_slide_stop)
    gravity = Gravity.CENTER
    textSize = 15f
    setTextColor(Color.WHITE)
    setTypeface(typeface, Typeface.BOLD)
    importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO
  }
  private val thumb = ImageView(context).apply {
    setImageResource(R.drawable.zf_alarm_sun)
    imageTintList = ColorStateList.valueOf(ColorUtils.blendARGB(accent, Color.BLACK, 0.22f))
    scaleType = ImageView.ScaleType.CENTER
    background = glassPill(dp(28), Color.WHITE)
    importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO
  }
  private var pointer = MotionEvent.INVALID_POINTER_ID
  private var downX = 0f
  private val travel get() = (width - thumb.width - dp(12)).coerceAtLeast(0).toFloat()

  init {
    background = glassPill(dp(34), Color.TRANSPARENT)
    contentDescription = context.getString(R.string.zf_alarm_slide_stop)
    isFocusable = true
    importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_YES
    addView(label, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT).apply { leftMargin = dp(56) })
    addView(thumb, LayoutParams(dp(56), dp(56), Gravity.LEFT or Gravity.CENTER_VERTICAL).apply { leftMargin = dp(6) })
    setOnClickListener { stop() }
  }

  override fun onInitializeAccessibilityNodeInfo(info: AccessibilityNodeInfo) {
    super.onInitializeAccessibilityNodeInfo(info)
    info.className = "android.widget.Button"
    if (isEnabled) {
      info.addAction(AccessibilityNodeInfo.AccessibilityAction(
        AccessibilityNodeInfo.ACTION_CLICK, context.getString(R.string.zf_alarm_stop),
      ))
    }
  }

  override fun onTouchEvent(event: MotionEvent): Boolean {
    when (event.actionMasked) {
      MotionEvent.ACTION_DOWN -> {
        if (!isEnabled || travel == 0f || event.x > thumb.right + dp(8)) return false
        thumb.animate().cancel()
        label.animate().cancel()
        updatePosition(0f)
        pointer = event.getPointerId(0)
        downX = event.x
      }
      MotionEvent.ACTION_MOVE -> {
        val index = event.findPointerIndex(pointer)
        if (index >= 0) updatePosition(event.getX(index) - downX)
      }
      MotionEvent.ACTION_UP -> {
        if (pointer == event.getPointerId(event.actionIndex)) {
          updatePosition(event.getX(event.actionIndex) - downX)
          if (travel > 0f && thumb.translationX >= travel * 0.72f) performClick() else reset()
        }
        pointer = MotionEvent.INVALID_POINTER_ID
      }
      MotionEvent.ACTION_POINTER_UP -> {
        if (pointer == event.getPointerId(event.actionIndex)) reset()
      }
      MotionEvent.ACTION_CANCEL -> reset()
    }
    return true
  }

  override fun performClick(): Boolean {
    if (!isEnabled) return false
    isEnabled = false
    return super.performClick()
  }

  private fun updatePosition(offset: Float) {
    thumb.translationX = offset.coerceIn(0f, travel)
    label.alpha = 1f - (thumb.translationX / maxOf(1f, travel * 0.55f)).coerceIn(0f, 1f)
  }

  private fun reset() {
    pointer = MotionEvent.INVALID_POINTER_ID
    thumb.animate().translationX(0f).setDuration(170L).start()
    label.animate().alpha(1f).setDuration(170L).start()
  }
}

private fun View.dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()

private fun glassPill(radius: Int, solidColor: Int) = GradientDrawable().apply {
  cornerRadius = radius.toFloat()
  if (solidColor == Color.TRANSPARENT) {
    setColor(0x21FFFFFF)
    setStroke(1, 0x54FFFFFF)
  } else {
    setColor(solidColor)
  }
}

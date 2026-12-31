package expo.modules.zfalarm

import android.app.Activity
import android.app.NotificationManager
import android.content.Intent
import android.graphics.Color
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.media.RingtoneManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.widget.TextView
import android.widget.Toast
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * 原生全屏响铃 Activity(对标系统时钟):
 * - setAlarmClock 到点后由系统全屏通知打开，无需启动 JS
 * - showWhenLocked + turnScreenOn + keepScreenOn
 * - 沉浸式全屏:隐藏状态栏/导航栏,挖孔区穿透(整块屏幕都是响铃页)
 * - 设计：主题色日出光晕、细体时间、上下排列的稍后与滑动停止
 * - 铃声:系统闹钟音循环播放,音量 10 秒渐强;振动循环
 * - 原生按钮:稍后 9 分钟(原生重排)/ 停止本次
 * - 自包含:全部状态来自 Intent extras,app 被杀不影响
 */
class AlarmActivity : Activity() {

  private var player: MediaPlayer? = null
  private var vibrator: Vibrator? = null
  private val handler = Handler(Looper.getMainLooper())
  private var accentColor = Color.parseColor("#4096FF")
  private var alarmLabel: TextView? = null
  private val activeTitles = linkedSetOf<String>()

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    // 锁屏显示 + 亮屏 + 常亮(flag 兼容 minSdk 24,27+ 走新 API)
    window.addFlags(
      WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
        or WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
        or WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
    )
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
      setShowWhenLocked(true)
      setTurnScreenOn(true)
    }

    window.attributes = window.attributes.apply {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
        layoutInDisplayCutoutMode =
          WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
      }
    }

    showAlarm(intent)

    // setContentView 创建 DecorView 后才能获取沉浸式全屏的控制器。
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      window.setDecorFitsSystemWindows(false)
      window.insetsController?.apply {
        hide(WindowInsets.Type.systemBars())
        systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
      }
    } else {
      @Suppress("DEPRECATION")
      window.decorView.systemUiVisibility = (
        View.SYSTEM_UI_FLAG_LAYOUT_STABLE
          or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
          or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
          or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
          or View.SYSTEM_UI_FLAG_FULLSCREEN
          or View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
        )
    }
  }

  override fun onNewIntent(next: Intent) {
    super.onNewIntent(next)
    val title = alarmTitle(next)
    dismissNotification(next)
    if (next.getLongExtra(EXTRA_EPOCH, -1L) == intent.getLongExtra(EXTRA_EPOCH, 0L)) {
      activeTitles.add(title)
      alarmLabel?.text = activeTitles.joinToString(" / ")
      return
    }
    stopRing()
    setIntent(next)
    showAlarm(next)
  }

  private fun showAlarm(alarm: Intent) {
    accentColor = runCatching { Color.parseColor(alarm.getStringExtra(EXTRA_ACCENT)) }
      .getOrDefault(Color.parseColor("#4096FF"))
    val title = alarmTitle(alarm)
    activeTitles.clear()
    activeTitles.add(title)
    dismissNotification(alarm)
    val epochMs = alarm.getLongExtra(EXTRA_EPOCH, 0L).takeIf { it > 0L } ?: System.currentTimeMillis()
    val group = alarm.getStringExtra(EXTRA_GROUP).orEmpty()
    val next = ZfPlanWidget.followingAlarm(this, group, epochMs)
    val detail = if (next == null) getString(R.string.zf_alarm_ringing)
      else getString(R.string.zf_alarm_later_today, ZfAlarmDisplay.time(this, next))
    val content = AlarmRingingContent(
      this, ZfPlanWidget.savedAccent(this) ?: accentColor, epochMs, title, detail,
      onSnooze = {
        runCatching { scheduleSnooze() }.onSuccess { dismissRing() }.onFailure {
          Toast.makeText(this, R.string.zf_alarm_snooze_failed, Toast.LENGTH_LONG).show()
        }
      },
      onStop = ::dismissRing,
    )
    alarmLabel = content.alarmLabel
    setContentView(content)
    startRing()
  }

  private fun alarmTitle(alarm: Intent): String =
    alarm.getStringExtra(EXTRA_TITLE).orEmpty().ifBlank { getString(R.string.zf_alarm_name) }

  private fun dismissNotification(alarm: Intent) {
    alarm.getStringExtra(EXTRA_ID)?.let {
      getSystemService(NotificationManager::class.java).cancel(it.hashCode())
    }
  }

  private fun dismissRing() {
    stopRing()
    finish()
  }

  private fun startRing() {
    try {
      val uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)
        ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
      player = MediaPlayer().apply {
        setDataSource(this@AlarmActivity, uri)
        setAudioAttributes(
          AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build()
        )
        isLooping = true
        prepare()
        setVolume(0.15f, 0.15f)
        start()
        var step = 0
        handler.postDelayed(object : Runnable {
          override fun run() {
            val volume = 0.15f + 0.085f * ++step
            player?.setVolume(volume, volume)
            if (step < 10) handler.postDelayed(this, 1000)
          }
        }, 1000)
      }
    } catch (e: Exception) {
      android.util.Log.e(TAG, "ringtone failed", e)
    }
    vibrator = getSystemService(Vibrator::class.java).apply {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        vibrate(VibrationEffect.createWaveform(longArrayOf(0, 400, 300, 400, 300), 0))
      } else {
        @Suppress("DEPRECATION")
        vibrate(longArrayOf(0, 400, 300, 400, 300), 0)
      }
    }
  }

  private fun stopRing() {
    handler.removeCallbacksAndMessages(null)
    try {
      player?.stop()
      player?.release()
    } catch (_: Exception) {}
    player = null
    vibrator?.cancel()
    vibrator = null
  }

  /** 原生贪睡:+9 分钟再响(自包含,不依赖 JS) */
  private fun scheduleSnooze() {
    val epochMs = System.currentTimeMillis() + 9 * 60e3.toLong()
    val time = SimpleDateFormat("HH:mm", Locale.ROOT).format(Date(epochMs))
    val scheduled = ZfAlarmSchedule.schedule(this, mapOf(
      "id" to "snooze:$epochMs", "epochMs" to epochMs,
      "title" to activeTitles.joinToString(" / "),
      "groupId" to "snooze", "timeId" to "snooze", "timeLabel" to time,
    ), String.format("#%06X", 0xFFFFFF and accentColor))
    checkNotNull(scheduled)
  }

  @Deprecated("Deprecated in Java")
  override fun onBackPressed() {
    // 响铃页不允许误触返回(必须显式 稍后/关闭)
  }

  override fun onDestroy() {
    stopRing()
    super.onDestroy()
  }

  companion object {
    const val EXTRA_ID = "id"
    const val EXTRA_EPOCH = "epochMs"
    const val EXTRA_TITLE = "title"
    const val EXTRA_BODY = "body"
    const val EXTRA_GROUP = "groupId"
    const val EXTRA_TIME_ID = "timeId"
    const val EXTRA_TIME_LABEL = "timeLabel"
    const val EXTRA_ACCENT = "accent"
    const val TAG = "ZfAlarmActivity"
  }
}

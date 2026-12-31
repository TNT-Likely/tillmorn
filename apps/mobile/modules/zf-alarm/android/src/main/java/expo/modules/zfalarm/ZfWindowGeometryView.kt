package expo.modules.zfalarm

import android.content.Context
import androidx.window.layout.FoldingFeature
import androidx.window.layout.WindowInfoTracker
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch

class ZfWindowGeometryView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  private val onGeometryChange by EventDispatcher()
  private var observation: Job? = null
  private var foldingFeature: FoldingFeature? = null
  private var lastGeometry: Map<String, Any>? = null

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    val activity = appContext.currentActivity ?: return
    observation = CoroutineScope(Dispatchers.Main.immediate).launch {
      WindowInfoTracker.getOrCreate(activity).windowLayoutInfo(activity).collect { info ->
        foldingFeature = info.displayFeatures.filterIsInstance<FoldingFeature>()
          .firstOrNull { it.isSeparating || it.orientation == FoldingFeature.Orientation.VERTICAL }
        publishGeometry()
      }
    }
  }

  override fun onDetachedFromWindow() {
    observation?.cancel()
    observation = null
    foldingFeature = null
    lastGeometry = null
    super.onDetachedFromWindow()
  }

  override fun onLayout(changed: Boolean, left: Int, top: Int, right: Int, bottom: Int) {
    super.onLayout(changed, left, top, right, bottom)
    publishGeometry()
  }

  private fun publishGeometry() {
    if (!isAttachedToWindow || width == 0 || height == 0) return
    val density = resources.displayMetrics.density
    val feature = foldingFeature
    val geometry: Map<String, Any> = if (feature == null) {
      mapOf("axis" to "none")
    } else {
      val frame = feature.bounds
      val position = IntArray(2).also { getLocationInWindow(it) }
      val vertical = feature.orientation == FoldingFeature.Orientation.VERTICAL
      val origin = if (vertical) position[0] else position[1]
      val start = if (vertical) frame.left else frame.top
      val end = if (vertical) frame.right else frame.bottom
      mapOf(
        "axis" to if (vertical) "vertical" else "horizontal",
        "start" to (start - origin) / density,
        "end" to (end - origin) / density,
        "span" to (if (vertical) width else height) / density,
      )
    }
    if (geometry != lastGeometry) {
      lastGeometry = geometry
      onGeometryChange(geometry)
    }
  }
}

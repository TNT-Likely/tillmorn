import ExpoModulesCore
import UIKit

final class ZfWindowGeometryView: ExpoView {
  let onGeometryChange = EventDispatcher()
  private var lastAxis = "none"
  private var lastRange: [CGFloat] = []

  override func layoutSubviews() {
    super.layoutSubviews()
    #if compiler(>=6.4)
    if #available(iOS 27.1, *), window != nil {
      // Calling from layoutSubviews observes hardware region changes even if the window size stays put.
      if let region = reservedRegions(kind: .division, options: .includeInactive).first {
        let frame = region.frame
        let vertical = frame.height >= frame.width
        let margins = region.margins
        let start = vertical ? frame.minX - max(0, margins.left) : frame.minY - max(0, margins.top)
        let end = vertical ? frame.maxX + max(0, margins.right) : frame.maxY + max(0, margins.bottom)
        let span = vertical ? bounds.width : bounds.height
        let axis = vertical ? "vertical" : "horizontal"
        let range = [start, end, span]
        if lastAxis != axis || lastRange != range {
          lastAxis = axis
          lastRange = range
          onGeometryChange(["axis": axis, "start": start, "end": end, "span": span])
        }
        return
      }
    }
    #endif
    if lastAxis != "none" {
      lastAxis = "none"
      lastRange = []
      onGeometryChange(["axis": "none"])
    }
  }
}

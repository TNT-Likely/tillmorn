import AlarmKit
import AppIntents
import Foundation

@available(iOS 26.0, *)
struct ZfAlarmMetadata: AlarmMetadata {
  let alarmKey: String
}

/// This intent is compiled into both the app module and the widget extension.
@available(iOS 26.0, *)
struct ZfStopSnoozedAlarmIntent: LiveActivityIntent {
  static let title: LocalizedStringResource = "Stop alarm"

  @Parameter(title: "Alarm identifier")
  var alarmID: String

  init() {}

  init(alarmID: UUID) {
    self.alarmID = alarmID.uuidString
  }

  func perform() throws -> some IntentResult {
    guard let id = UUID(uuidString: alarmID) else { return .result() }
    let manager = AlarmManager.shared
    do {
      try manager.cancel(id: id)
    } catch {
      if try manager.alarms.contains(where: { $0.id == id }) { throw error }
    }
    return .result()
  }
}

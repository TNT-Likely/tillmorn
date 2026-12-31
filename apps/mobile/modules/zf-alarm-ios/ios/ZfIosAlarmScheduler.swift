import AlarmKit
import ActivityKit
import Foundation
import os
import SwiftUI
import UserNotifications

private let logger = Logger(subsystem: "com.tntlikely.zhouerfuqi", category: "ZfAlarmIos")

/// JS 的调度队列串行调用注册、清理和取消。
final class ZfIosAlarmScheduler {
  private struct Registration {
    let uuid: UUID
    let title: String?
    let stopTitle: String?
    let requestedSnooze: Bool?
  }

  private static let registrationsKey = "zf.alarm.registrations.v2"
  private static let legacyIdMapKey = "zf.alarm.idmap.v1"
  private let notifications = UNUserNotificationCenter.current()
  private let defaults = UserDefaults.standard

  private var registrations: [String: Registration] {
    get {
      if let saved = defaults.dictionary(forKey: Self.registrationsKey) as? [String: [String: String]] {
        return saved.compactMapValues { entry in
          guard let uuid = entry["uuid"].flatMap(UUID.init(uuidString:)) else { return nil }
          return Registration(uuid: uuid, title: entry["title"], stopTitle: entry["stopTitle"],
            requestedSnooze: entry["requestedSnooze"].map { $0 == "true" })
        }
      }
      let legacy = defaults.dictionary(forKey: Self.legacyIdMapKey) as? [String: String] ?? [:]
      return legacy.compactMapValues { UUID(uuidString: $0).map {
        Registration(uuid: $0, title: nil, stopTitle: nil, requestedSnooze: nil)
      } }
    }
    set {
      defaults.set(newValue.mapValues { registration in
        var entry = ["uuid": registration.uuid.uuidString]
        entry["title"] = registration.title
        entry["stopTitle"] = registration.stopTitle
        entry["requestedSnooze"] = registration.requestedSnooze.map { $0 ? "true" : "false" }
        return entry
      }, forKey: Self.registrationsKey)
    }
  }

  /// AlarmKit 只返回本 App 的闹钟。旧版重新分配 UUID 时留下了没有映射的条目。
  func pruneOrphanedAlarms() {
    guard #available(iOS 26.0, *) else { return }
    let manager = AlarmManager.shared
    guard manager.authorizationState == .authorized else { return }

    do {
      let saved = registrations
      let alarms = try manager.alarms
      let tracked = Set(saved.values.map(\.uuid))
      for alarm in alarms where !tracked.contains(alarm.id) {
        try cancelIfPresent(alarm.id, in: manager)
      }
      let activeIDs = Set(alarms.map(\.id))
      let retained = saved.filter { activeIDs.contains($0.value.uuid) }
      if retained.count != saved.count {
        registrations = retained
      }
    } catch {
      logger.warning("AlarmKit orphan cleanup failed: \(error.localizedDescription, privacy: .public)")
    }
  }

  func schedule(id: String, epochMs: Double, title: String, body: String) async throws -> String {
    let date = Date(timeIntervalSince1970: epochMs / 1000)
    guard date.timeIntervalSinceNow > 0.5 else { return "skipped" }
    let displayTitle = title.isEmpty
      ? Bundle.main.localizedString(forKey: "alarm.name", value: "Alarm", table: nil)
      : title

    if #available(iOS 26.0, *), try await scheduleWithAlarmKit(id: id, date: date, title: displayTitle) {
      removeNotifications(for: id)
      return "alarmkit"
    }

    let interval = date.timeIntervalSinceNow
    guard interval > 0 else { return "skipped" }
    let settings = await notifications.notificationSettings()
    guard [.authorized, .provisional, .ephemeral].contains(settings.authorizationStatus) else { return "skipped" }
    let content = UNMutableNotificationContent()
    content.title = displayTitle
    content.body = body
    content.sound = .default
    content.interruptionLevel = .timeSensitive
    let formatter = DateFormatter()
    formatter.timeStyle = .short
    content.userInfo["zfTimeLabel"] = formatter.string(from: date)

    let trigger = UNTimeIntervalNotificationTrigger(timeInterval: interval, repeats: false)
    try await notifications.add(UNNotificationRequest(identifier: id, content: content, trigger: trigger))
    return "notification"
  }

  func cancel(id: String, preservingDeliveredAlarm: Bool = false) throws -> Bool {
    removeNotifications(for: id)
    guard #available(iOS 26.0, *), let registration = registrations[id] else { return false }

    let manager = AlarmManager.shared
    if manager.authorizationState == .authorized {
      if preservingDeliveredAlarm,
         let alarm = try manager.alarms.first(where: { $0.id == registration.uuid }),
         alarm.state != .scheduled {
        // A delivered alarm can still be ringing or snoozing after its original time left the JS horizon.
        return false
      }
      try cancelIfPresent(registration.uuid, in: manager)
    }
    registrations[id] = nil
    return true
  }

  private func removeNotifications(for id: String) {
    notifications.removePendingNotificationRequests(withIdentifiers: [id])
    notifications.removeDeliveredNotifications(withIdentifiers: [id])
  }

  @available(iOS 26.0, *)
  private func scheduleWithAlarmKit(id: String, date: Date, title: String) async throws -> Bool {
    let manager = AlarmManager.shared
    guard manager.authorizationState == .authorized else { return false }
    let stopTitle: String?
    if #available(iOS 26.1, *) {
      stopTitle = nil
    } else {
      stopTitle = Bundle.main.localizedString(forKey: "alarm.stop", value: "Stop", table: nil)
    }

    let snooze = ActivityAuthorizationInfo().areActivitiesEnabled
      ? Alarm.CountdownDuration(preAlert: nil, postAlert: 9 * 60)
      : nil
    let registration = registrations[id]
    let uuid = registration?.uuid ?? UUID()
    let updated = Registration(uuid: uuid, title: title, stopTitle: stopTitle, requestedSnooze: snooze != nil)
    if let registration, let existing = try manager.alarms.first(where: { $0.id == uuid }) {
      let retainedFallback = snooze != nil && registration.requestedSnooze == true && existing.countdownDuration == nil
      if existing.schedule == .fixed(date), registration.title == title, registration.stopTitle == stopTitle,
         existing.countdownDuration == snooze || retainedFallback {
        if registration.requestedSnooze != updated.requestedSnooze {
          registrations[id] = updated
        }
        return true
      }
      // AlarmKit 拒绝覆盖仍存在的 UUID。只有修改时才替换系统条目。
      try cancelIfPresent(uuid, in: manager)
    }

    // 先保存 UUID，避免系统已接收闹钟、进程退出后却找不到这条记录。
    registrations[id] = updated
    do {
      let config = configuration(id: id, date: date, title: title, stopTitle: stopTitle, snooze: snooze)
      _ = try await manager.schedule(id: uuid, configuration: config)
      return true
    } catch {
      logger.warning("AlarmKit schedule failed: \(error.localizedDescription, privacy: .public)")
      // 只有确认没有对应系统闹钟后才降级，避免系统闹钟和通知同时提醒。
      guard manager.authorizationState == .authorized else { return false }
      if try manager.alarms.contains(where: { $0.id == uuid }) { return true }
      guard snooze != nil else { return false }

      // A refused Live Activity configuration must not prevent the AlarmKit alert itself.
      do {
        let config = configuration(id: id, date: date, title: title, stopTitle: stopTitle, snooze: nil)
        _ = try await manager.schedule(id: uuid, configuration: config)
        return true
      } catch {
        logger.warning("AlarmKit schedule without snooze failed: \(error.localizedDescription, privacy: .public)")
        guard manager.authorizationState == .authorized else { return false }
        return try manager.alarms.contains { $0.id == uuid }
      }
    }
  }

  @available(iOS 26.0, *)
  private func configuration(
    id: String,
    date: Date,
    title: String,
    stopTitle: String?,
    snooze: Alarm.CountdownDuration?
  ) -> AlarmManager.AlarmConfiguration<ZfAlarmMetadata> {
    let localizedTitle = LocalizedStringResource(stringLiteral: title)
    let secondaryButton = snooze.map { _ in
      let label = Bundle.main.localizedString(forKey: "alarm.snoozeNine", value: "Snooze 9 min", table: nil)
      return AlarmButton(text: LocalizedStringResource(stringLiteral: label),
        textColor: .white, systemImageName: "moon.fill")
    }
    let behavior: AlarmPresentation.Alert.SecondaryButtonBehavior? = snooze == nil ? nil : .countdown
    let alert: AlarmPresentation.Alert
    if #available(iOS 26.1, *) {
      alert = AlarmPresentation.Alert(title: localizedTitle,
        secondaryButton: secondaryButton, secondaryButtonBehavior: behavior)
    } else {
      let stop = AlarmButton(text: LocalizedStringResource(stringLiteral: stopTitle ?? "Stop"),
        textColor: .white, systemImageName: "stop.circle.fill")
      alert = AlarmPresentation.Alert(title: localizedTitle, stopButton: stop,
        secondaryButton: secondaryButton, secondaryButtonBehavior: behavior)
    }

    let countdown = snooze.map { _ in AlarmPresentation.Countdown(title: localizedTitle) }
    let attributes = AlarmAttributes(
      presentation: AlarmPresentation(alert: alert, countdown: countdown),
      metadata: ZfAlarmMetadata(alarmKey: id),
      tintColor: Color(red: 74 / 255, green: 123 / 255, blue: 181 / 255)
    )
    return .init(countdownDuration: snooze, schedule: .fixed(date), attributes: attributes)
  }

  @available(iOS 26.0, *)
  private func cancelIfPresent(_ uuid: UUID, in manager: AlarmManager) throws {
    do {
      try manager.cancel(id: uuid)
    } catch {
      // 单次闹钟可能刚被系统或手表停止，列表里已经没有它。
      if try manager.alarms.contains(where: { $0.id == uuid }) { throw error }
    }
  }
}

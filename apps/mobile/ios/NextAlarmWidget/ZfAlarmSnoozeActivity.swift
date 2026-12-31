import ActivityKit
import AlarmKit
import SwiftUI
import WidgetKit

@available(iOS 26.0, *)
struct ZfAlarmSnoozeActivity: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: AlarmAttributes<ZfAlarmMetadata>.self) { context in
      HStack(spacing: 12) {
        Image(systemName: "alarm.fill")
          .font(.title3)
          .foregroundStyle(context.attributes.tintColor)
          .accessibilityHidden(true)
        VStack(alignment: .leading, spacing: 3) {
          Text(context.attributes.presentation.alert.title)
            .font(.subheadline.weight(.semibold))
            .lineLimit(1)
          remainingTime(context.state.mode)
            .font(.title2.weight(.light))
            .monospacedDigit()
        }
        Spacer(minLength: 8)
        stopButton(context.state.alarmID)
      }
      .padding(16)
    } dynamicIsland: { context in
      DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          Image(systemName: "alarm.fill")
            .foregroundStyle(context.attributes.tintColor)
            .accessibilityHidden(true)
        }
        DynamicIslandExpandedRegion(.center) {
          Text(context.attributes.presentation.alert.title)
            .font(.subheadline.weight(.semibold))
            .lineLimit(1)
        }
        DynamicIslandExpandedRegion(.trailing) {
          stopButton(context.state.alarmID)
        }
        DynamicIslandExpandedRegion(.bottom) {
          remainingTime(context.state.mode)
            .font(.title2.weight(.light))
            .monospacedDigit()
        }
      } compactLeading: {
        Image(systemName: "alarm.fill")
          .foregroundStyle(context.attributes.tintColor)
      } compactTrailing: {
        remainingTime(context.state.mode)
          .monospacedDigit()
          .lineLimit(1)
          .minimumScaleFactor(0.75)
          .frame(maxWidth: 46)
      } minimal: {
        Image(systemName: "alarm.fill")
          .foregroundStyle(context.attributes.tintColor)
      }
    }
  }

  private func stopButton(_ id: UUID) -> some View {
    Button(intent: ZfStopSnoozedAlarmIntent(alarmID: id)) {
      Label(LocalizedStringKey("widget.stopAlarm"), systemImage: "stop.fill")
        .labelStyle(.iconOnly)
        .font(.subheadline.weight(.semibold))
        .frame(width: 44, height: 44)
    }
    .buttonStyle(.borderless)
  }

  @ViewBuilder
  private func remainingTime(_ mode: AlarmPresentationState.Mode) -> some View {
    switch mode {
    case .countdown(let countdown):
      Text(timerInterval: countdown.startDate...max(countdown.startDate, countdown.fireDate), countsDown: true)
    case .paused(let paused):
      let remaining = max(0, paused.totalCountdownDuration - paused.previouslyElapsedDuration)
      Text(Duration.seconds(remaining).formatted(.time(pattern: .minuteSecond)))
    case .alert(let alert):
      Text(String(format: "%02d:%02d", alert.time.hour, alert.time.minute))
    @unknown default:
      Text("—")
    }
  }
}

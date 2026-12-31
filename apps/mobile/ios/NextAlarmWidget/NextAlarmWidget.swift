import SwiftUI
import WidgetKit

private let appGroup = "group.com.tntlikely.zhouerfuqi"
private let planKey = "zf.next.alarms.v1"

// MARK: - Localization

private struct WidgetLocalization {
  let locale: Locale
  let isChinese: Bool
  private let bundle: Bundle

  init() {
    let language = UserDefaults(suiteName: appGroup)?.string(forKey: "zf.next.alarms.language")
      ?? Bundle.main.preferredLocalizations.first ?? "en"
    bundle = Bundle.main.url(forResource: language, withExtension: "lproj").flatMap(Bundle.init(url:)) ?? .main
    isChinese = language.lowercased().hasPrefix("zh")
    let preferredLanguage = Locale(identifier: language).language
    let current = Locale.autoupdatingCurrent
    var components = Locale.Components(
      languageCode: preferredLanguage.languageCode,
      script: preferredLanguage.script,
      languageRegion: current.region
    )
    components.calendar = .gregorian
    components.hourCycle = current.hourCycle
    locale = Locale(components: components)
  }

  func text(_ key: String) -> String {
    bundle.localizedString(forKey: key, value: nil, table: nil)
  }

  func format(_ key: String, _ args: CVarArg...) -> String {
    String(format: text(key), locale: locale, arguments: args)
  }
}

// MARK: - v17 sRGB Color Mixing & Theme

private struct RGBColor {
  let r: Double
  let g: Double
  let b: Double

  static let defaultAccent = RGBColor(r: 22.0 / 255.0, g: 119.0 / 255.0, b: 1.0)
  static let heroDark = RGBColor(hex: "#1B1020")
  static let heroWarm = RGBColor(hex: "#FFE4CC")
  static let deepLightBase = RGBColor(hex: "#2B140A")
  static let deepDarkBase = RGBColor(hex: "#FFE9D6")
  static let cardLightBase = RGBColor(hex: "#FFFCF8")
  static let cardDarkBase = RGBColor(hex: "#211914")
  static let inkLightBase = RGBColor(hex: "#2E211A")
  static let inkDarkBase = RGBColor(hex: "#F7EDE4")

  init(r: Double, g: Double, b: Double) {
    self.r = r
    self.g = g
    self.b = b
  }

  init(hex: String, fallback: RGBColor = .defaultAccent) {
    let value = hex.trimmingCharacters(in: CharacterSet.alphanumerics.inverted)
    guard value.count == 6, let number = UInt64(value, radix: 16) else {
      self = fallback
      return
    }
    self.r = Double((number >> 16) & 0xff) / 255.0
    self.g = Double((number >> 8) & 0xff) / 255.0
    self.b = Double(number & 0xff) / 255.0
  }

  /// Exact CSS `color-mix(in srgb, self (weight * 100)%, other)`
  func mixed(with other: RGBColor, weight: Double) -> RGBColor {
    RGBColor(
      r: r * weight + other.r * (1.0 - weight),
      g: g * weight + other.g * (1.0 - weight),
      b: b * weight + other.b * (1.0 - weight)
    )
  }

  var color: Color { Color(red: r, green: g, blue: b) }
  func color(opacity: Double) -> Color { Color(red: r, green: g, blue: b, opacity: opacity) }
}

private struct WidgetTheme {
  let accent: Color
  let heroGradient: LinearGradient
  let card: Color
  let ink: Color
  let ink2: Color
  let ink3: Color
  let deep: Color
  let fill: Color
  let soft: Color
  let line: Color
  let dotMuted: Color

  init(accentHex: String, colorScheme: ColorScheme) {
    let acc = RGBColor(hex: accentHex)
    let dark = colorScheme == .dark
    let cardRGB = dark ? acc.mixed(with: .cardDarkBase, weight: 0.08) : .cardLightBase
    let inkRGB = dark ? RGBColor.inkDarkBase : acc.mixed(with: .inkLightBase, weight: 0.14)

    self.accent = acc.color
    self.heroGradient = LinearGradient(
      stops: [
        .init(color: acc.mixed(with: .heroDark, weight: 0.88).color, location: 0.0),
        .init(color: acc.color, location: 0.42),
        .init(color: acc.mixed(with: .heroWarm, weight: 0.48).color, location: 1.0),
      ],
      startPoint: UnitPoint(x: 0.25, y: 0.0),
      endPoint: UnitPoint(x: 0.75, y: 1.0)
    )
    self.card = cardRGB.color
    self.ink = inkRGB.color
    self.ink2 = inkRGB.color(opacity: dark ? 0.60 : 0.62)
    self.ink3 = inkRGB.color(opacity: dark ? 0.32 : 0.34)
    self.deep = (dark
      ? acc.mixed(with: .deepDarkBase, weight: 0.50)
      : acc.mixed(with: .deepLightBase, weight: 0.62)
    ).color
    self.fill = acc.color(opacity: dark ? 0.15 : 0.09)
    self.soft = acc.color(opacity: dark ? 0.26 : 0.15)
    self.line = acc.color(opacity: dark ? 0.20 : 0.14)
    self.dotMuted = acc.mixed(with: cardRGB, weight: 0.45).color
  }
}

// MARK: - Payload Models

private struct PlannedAlarm: Decodable {
  let epochMs: Double
  let title: String
  let date: String?
  let time: String?
  let shiftName: String?
  let isoDate: String?

  var timestamp: Date { Date(timeIntervalSince1970: epochMs / 1000) }
  var calendarDate: String { isoDate.flatMap { $0.isEmpty ? nil : $0 } ?? localISODate(for: timestamp) }

  init(epochMs: Double, title: String, date: String?, time: String?, shiftName: String? = nil, isoDate: String? = nil) {
    self.epochMs = epochMs
    self.title = title
    self.date = date
    self.time = time
    self.shiftName = shiftName
    self.isoDate = isoDate
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    epochMs = try container.decode(Double.self, forKey: .epochMs)
    title = (try? container.decode(String.self, forKey: .title)) ?? ""
    date = try container.decodeIfPresent(String.self, forKey: .date)
    time = try container.decodeIfPresent(String.self, forKey: .time)
    shiftName = try container.decodeIfPresent(String.self, forKey: .shiftName)
    isoDate = try? container.decodeIfPresent(String.self, forKey: .isoDate)
  }

  private enum CodingKeys: String, CodingKey {
    case epochMs, title, date, time, shiftName, isoDate
  }
}

private struct PlannedDay: Decodable {
  let date: String
  let label: String
  let weekday: String
  let ring: Bool
  let count: Int
  let times: [String]
  let title: String
  let firstHour: Double?
  let shortLabel: String
  let dayNumber: Int
  let isToday: Bool
  let isNext: Bool

  init(
    date: String,
    label: String,
    weekday: String,
    ring: Bool,
    count: Int,
    times: [String],
    title: String,
    firstHour: Double?,
    shortLabel: String,
    dayNumber: Int,
    isToday: Bool,
    isNext: Bool
  ) {
    self.date = date
    self.label = label
    self.weekday = weekday
    self.ring = ring
    self.count = count
    self.times = times
    self.title = title
    self.firstHour = firstHour
    self.shortLabel = shortLabel
    self.dayNumber = dayNumber
    self.isToday = isToday
    self.isNext = isNext
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    let decodedDate = (try? container.decode(String.self, forKey: .date)) ?? ""
    let decodedRing = (try? container.decode(Bool.self, forKey: .ring)) ?? false
    let decodedTimes = (try? container.decode([String].self, forKey: .times)) ?? []

    date = decodedDate
    label = (try? container.decode(String.self, forKey: .label)) ?? ""
    weekday = (try? container.decode(String.self, forKey: .weekday)) ?? ""
    ring = decodedRing
    count = (try? container.decode(Int.self, forKey: .count)) ?? 0
    times = decodedTimes
    title = (try? container.decode(String.self, forKey: .title)) ?? ""

    if let decodedHour = try? container.decodeIfPresent(Double.self, forKey: .firstHour) {
      firstHour = decodedHour
    } else if decodedRing, let first = decodedTimes.first {
      firstHour = Self.parseHour(from: first)
    } else {
      firstHour = nil
    }

    shortLabel = (try? container.decode(String.self, forKey: .shortLabel)) ?? ""

    if let decodedDay = try? container.decode(Int.self, forKey: .dayNumber), decodedDay > 0 {
      dayNumber = decodedDay
    } else {
      dayNumber = Self.parseDayNumber(from: decodedDate)
    }

    isToday = (try? container.decode(Bool.self, forKey: .isToday)) ?? false
    isNext = (try? container.decode(Bool.self, forKey: .isNext)) ?? false
  }

  private static func parseHour(from timeString: String) -> Double? {
    let trimmed = timeString.trimmingCharacters(in: .whitespacesAndNewlines)
    let upper = trimmed.uppercased()
    let isPM = upper.contains("PM") || trimmed.contains("下午") || trimmed.contains("晚上")
    let isAM = upper.contains("AM") || trimmed.contains("上午") || trimmed.contains("凌晨")
    let digitsOnly = trimmed.components(separatedBy: CharacterSet(charactersIn: "0123456789:").inverted).joined()
    let parts = digitsOnly.split(separator: ":")
    guard parts.count >= 2, var hour = Int(parts[0]), let minute = Int(parts[1]) else { return nil }
    if isPM && hour < 12 { hour += 12 }
    if isAM && hour == 12 { hour = 0 }
    return Double(hour) + Double(minute) / 60.0
  }

  private static func parseDayNumber(from isoDate: String) -> Int {
    let parts = isoDate.split(separator: "-")
    guard parts.count == 3, let day = Int(parts[2]) else { return 0 }
    return day
  }

  private enum CodingKeys: String, CodingKey {
    case date, label, weekday, ring, count, times, title
    case firstHour, shortLabel, dayNumber, isToday, isNext
  }
}

private struct WidgetPayload: Decodable {
  let items: [PlannedAlarm]
  let days: [PlannedDay]
  let accent: String

  init(items: [PlannedAlarm], days: [PlannedDay], accent: String) {
    self.items = items
    self.days = days
    self.accent = accent
  }

  init(from decoder: Decoder) throws {
    let single = try decoder.singleValueContainer()
    if let oldItems = try? single.decode([PlannedAlarm].self) {
      items = oldItems
      days = []
      accent = "#1677FF"
      return
    }
    let container = try decoder.container(keyedBy: CodingKeys.self)
    items = (try? container.decode([PlannedAlarm].self, forKey: .items)) ?? []
    days = (try? container.decode([PlannedDay].self, forKey: .days)) ?? []
    accent = (try? container.decode(String.self, forKey: .accent)) ?? "#1677FF"
  }

  private enum CodingKeys: String, CodingKey { case items, days, accent }
}

// MARK: - Timeline

private struct NextAlarmEntry: TimelineEntry {
  let date: Date
  let upcoming: [PlannedAlarm]
  let days: [PlannedDay]
  let accent: String

  var alarm: PlannedAlarm? { upcoming.first }
  var secondAlarm: PlannedAlarm? { upcoming.dropFirst().first }
}

private var plannerCalendar: Calendar {
  var calendar = Calendar(identifier: .gregorian)
  calendar.timeZone = .autoupdatingCurrent
  return calendar
}

private func localISODate(for date: Date, calendar: Calendar = plannerCalendar) -> String {
  let comps = calendar.dateComponents([.year, .month, .day], from: date)
  return String(format: "%04d-%02d-%02d", comps.year ?? 0, comps.month ?? 0, comps.day ?? 0)
}

private func calendarURL(for date: String? = nil) -> URL {
  var components = URLComponents()
  components.scheme = "zhouerfuqi"
  components.host = ""
  components.path = "/calendar"
  if let date {
    components.queryItems = [URLQueryItem(name: "date", value: date)]
  }
  return components.url!
}

private struct NextAlarmProvider: TimelineProvider {
  func placeholder(in context: Context) -> NextAlarmEntry {
    let now = Date.now
    let calendar = plannerCalendar
    let copy = WidgetLocalization()

    let day1 = calendar.date(byAdding: .day, value: 1, to: now) ?? now
    let day2 = calendar.date(byAdding: .day, value: 2, to: now) ?? now
    let alarm1Date = calendar.date(bySettingHour: 6, minute: 40, second: 0, of: day1) ?? day1
    let alarm2Date = calendar.date(bySettingHour: 6, minute: 50, second: 0, of: day1) ?? day1
    let alarm3Date = calendar.date(bySettingHour: 6, minute: 40, second: 0, of: day2) ?? day2

    let shift = copy.text("widget.exampleShift")
    let sampleAlarms = [
      PlannedAlarm(
        epochMs: alarm1Date.timeIntervalSince1970 * 1000,
        title: copy.text("widget.example"),
        date: nil,
        time: "06:40",
        shiftName: shift
      ),
      PlannedAlarm(
        epochMs: alarm2Date.timeIntervalSince1970 * 1000,
        title: copy.text("widget.exampleSecond"),
        date: nil,
        time: "06:50",
        shiftName: shift
      ),
      PlannedAlarm(
        epochMs: alarm3Date.timeIntervalSince1970 * 1000,
        title: copy.text("widget.example"),
        date: nil,
        time: "06:40",
        shiftName: shift
      ),
    ]

    let pattern: [(Bool, Double?, String)] = copy.isChinese
      ? [(false, nil, "休"), (true, 6.667, "早"), (true, 6.667, "早"), (true, 17.0, "晚"), (true, 17.0, "晚"), (false, nil, "休")]
      : [(false, nil, "Off"), (true, 6.667, "E"), (true, 6.667, "E"), (true, 17.0, "N"), (true, 17.0, "N"), (false, nil, "Off")]

    let sampleDays: [PlannedDay] = (0..<14).map { offset in
      let d = calendar.date(byAdding: .day, value: offset, to: now) ?? now
      let slot = pattern[offset % pattern.count]
      return PlannedDay(
        date: localISODate(for: d, calendar: calendar),
        label: d.formatted(.dateTime.month(.abbreviated).day().locale(copy.locale)),
        weekday: d.formatted(.dateTime.weekday(.abbreviated).locale(copy.locale)),
        ring: slot.0,
        count: slot.0 ? 1 : 0,
        times: slot.0 ? [slot.1 == 17.0 ? "17:00" : "06:40"] : [],
        title: slot.0 ? copy.text("widget.example") : "",
        firstHour: slot.1,
        shortLabel: slot.2,
        dayNumber: calendar.component(.day, from: d),
        isToday: offset == 0,
        isNext: offset == 1
      )
    }

    return NextAlarmEntry(date: now, upcoming: sampleAlarms, days: sampleDays, accent: "#1677FF")
  }

  func getSnapshot(in context: Context, completion: @escaping (NextAlarmEntry) -> Void) {
    completion(context.isPreview ? placeholder(in: context) : entry(at: .now, payload: readPlan()))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<NextAlarmEntry>) -> Void) {
    let now = Date()
    let payload = readPlan()
    let alarms = payload.items.filter { $0.timestamp > now }.sorted { $0.epochMs < $1.epochMs }
    let calendar = plannerCalendar
    let startOfToday = calendar.startOfDay(for: now)
    let midnights = (1...7).compactMap { calendar.date(byAdding: .day, value: $0, to: startOfToday) }
    var changeDates = Set(alarms.prefix(48).map(\.timestamp))
    for midnight in midnights where midnight > now {
      changeDates.insert(midnight)
    }
    let updates = changeDates.sorted()
    let entries = [entry(at: now, payload: payload)] + updates.map { entry(at: $0, payload: payload) }
    completion(Timeline(entries: entries, policy: .never))
  }

  private func entry(at date: Date, payload: WidgetPayload) -> NextAlarmEntry {
    let upcoming = payload.items
      .filter { $0.timestamp > date }
      .sorted { $0.epochMs < $1.epochMs }
    return NextAlarmEntry(
      date: date,
      upcoming: upcoming,
      days: payload.days,
      accent: payload.accent
    )
  }

  private func readPlan() -> WidgetPayload {
    guard let json = UserDefaults(suiteName: appGroup)?.string(forKey: planKey),
          let data = json.data(using: .utf8) else {
      return WidgetPayload(items: [], days: [], accent: "#1677FF")
    }
    return (try? JSONDecoder().decode(WidgetPayload.self, from: data))
      ?? WidgetPayload(items: [], days: [], accent: "#1677FF")
  }
}

// MARK: - Decorative Orbit Rings

private struct OrbitRingsOverlay: View {
  let size: CGFloat
  let alpha: Double

  var body: some View {
    ZStack {
      ForEach(Array([0.30, 0.44, 0.58].enumerated()), id: \.offset) { index, ratio in
        Circle()
          .stroke(Color.white.opacity(max(0.04, alpha - Double(index) * 0.04)), lineWidth: 1)
          .frame(width: size * ratio / 0.6, height: size * ratio / 0.6)
      }
      let radius = size * 0.44 / 1.2
      Circle()
        .fill(Color.white.opacity(0.75))
        .frame(width: 6.4, height: 6.4)
        .offset(x: radius * cos(-1.1), y: radius * sin(-1.1))
    }
    .frame(width: size, height: size)
    .allowsHitTesting(false)
  }
}

// MARK: - Rhythm Scatter Plot (Medium Widget Right Column)

private struct ResolvedDay: Identifiable {
  let id: Int
  let date: String
  let dayNumber: Int
  let shortLabel: String
  let ring: Bool
  let firstHour: Double?
  let isToday: Bool
  let isNext: Bool
}

private extension NextAlarmEntry {
  func resolvedDays(copy: WidgetLocalization) -> [ResolvedDay] {
    let calendar = plannerCalendar
    let todayISO = localISODate(for: date, calendar: calendar)
    let nextISO = alarm?.calendarDate
    let offText = copy.text("widget.off")
    let onText = copy.text("widget.on")
    let sourceDays = days.filter { $0.date.isEmpty || $0.date >= todayISO }

    return sourceDays.prefix(14).enumerated().map { index, day in
      let fallbackDay = calendar.date(byAdding: .day, value: index, to: date) ?? date
      let dayDate = day.date.isEmpty ? localISODate(for: fallbackDay, calendar: calendar) : day.date
      return ResolvedDay(
        id: index,
        date: dayDate,
        dayNumber: day.dayNumber > 0 ? day.dayNumber : calendar.component(.day, from: fallbackDay),
        shortLabel: day.shortLabel.isEmpty ? (day.ring ? onText : offText) : day.shortLabel,
        ring: day.ring,
        firstHour: day.firstHour,
        isToday: dayDate == todayISO,
        isNext: dayDate == nextISO
      )
    }
  }
}

private struct RhythmScatterPlot: View {
  let days: [ResolvedDay]
  let theme: WidgetTheme
  var compact = false
  private let copy = WidgetLocalization()

  var body: some View {
    HStack(alignment: .bottom, spacing: 2) {
      ForEach(days.prefix(7)) { day in
        VStack(spacing: compact ? 2 : 4) {
          GeometryReader { geo in
            ZStack {
              if day.ring {
                Capsule()
                  .fill(theme.fill)
                  .frame(width: 2, height: geo.size.height)
                  .position(x: geo.size.width / 2, y: geo.size.height / 2)

                let fraction = min(max((day.firstHour ?? 7.0) / 24.0, 0.10), 0.90)
                let y = geo.size.height * fraction

                if day.isNext {
                  Circle()
                    .fill(theme.soft)
                    .frame(width: compact ? 12 : 18, height: compact ? 12 : 18)
                    .position(x: geo.size.width / 2, y: y)
                  Circle()
                    .fill(theme.accent)
                    .widgetAccentable()
                    .frame(width: compact ? 7 : 10.5, height: compact ? 7 : 10.5)
                    .position(x: geo.size.width / 2, y: y)
                } else {
                  Circle()
                    .fill(theme.dotMuted)
                    .frame(width: compact ? 6 : 8.5, height: compact ? 6 : 8.5)
                    .position(x: geo.size.width / 2, y: y)
                }
              }
            }
          }
          .frame(maxHeight: .infinity)

          if !compact {
            Text(day.shortLabel)
              .font(.system(size: 10, weight: .bold))
              .foregroundStyle(day.ring ? theme.ink2 : theme.ink3)
              .lineLimit(1)
              .minimumScaleFactor(0.7)
          }

          Text("\(day.dayNumber)")
            .font(.system(size: compact ? 10 : 11, weight: .bold))
            .monospacedDigit()
            .foregroundStyle(day.isToday ? Color.white : theme.ink)
            .frame(width: compact ? 15 : 19, height: compact ? 15 : 19)
            .background(
              Circle()
                .fill(day.isToday ? theme.accent : .clear)
                .widgetAccentable(day.isToday)
            )
        }
        .frame(maxWidth: .infinity)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(accessibleDay(day))
      }
    }
  }

  private func accessibleDay(_ day: ResolvedDay) -> String {
    let label = day.ring ? copy.text("widget.on") : copy.text("widget.off")
    return copy.format("widget.dayStatus", day.date, label)
  }
}

// MARK: - Main Widget View

private struct NextAlarmView: View {
  let entry: NextAlarmEntry
  @Environment(\.widgetFamily) private var family
  @Environment(\.colorScheme) private var colorScheme
  private let copy = WidgetLocalization()

  private var theme: WidgetTheme {
    WidgetTheme(accentHex: entry.accent, colorScheme: colorScheme)
  }

  private var calendar: Calendar { plannerCalendar }

  private var isAccessory: Bool {
    switch family {
    case .accessoryCircular, .accessoryRectangular, .accessoryInline:
      return true
    default:
      return false
    }
  }

  // MARK: Formatting Helpers

  private func timeText(for alarm: PlannedAlarm?) -> String {
    guard let alarm else { return "—" }
    if let time = alarm.time, !time.isEmpty { return time }
    return alarm.timestamp.formatted(.dateTime.hour().minute().locale(copy.locale))
  }

  private func dayPrefix(for date: Date) -> String {
    if calendar.isDate(date, inSameDayAs: entry.date) {
      return copy.text("widget.today")
    }
    if let tomorrow = calendar.date(byAdding: .day, value: 1, to: entry.date),
       calendar.isDate(date, inSameDayAs: tomorrow) {
      return copy.text("widget.tomorrow")
    }
    return date.formatted(.dateTime.month(.abbreviated).day().locale(copy.locale))
  }

  private func weekdayText(for date: Date) -> String {
    date.formatted(.dateTime.weekday(.abbreviated).locale(copy.locale))
  }

  private func dateWithWeekday(for alarm: PlannedAlarm) -> String {
    let dayPart = (alarm.date?.isEmpty == false)
      ? alarm.date!
      : alarm.timestamp.formatted(.dateTime.month(.abbreviated).day().locale(copy.locale))
    let wd = weekdayText(for: alarm.timestamp)
    return "\(dayPart) \(wd)"
  }

  private func relativeHeaderDate(for alarm: PlannedAlarm) -> String {
    let prefix = dayPrefix(for: alarm.timestamp)
    let wd = weekdayText(for: alarm.timestamp)
    return "\(prefix) \(wd)"
  }

  private func shiftOrShortTitle(for alarm: PlannedAlarm) -> String {
    if let shift = alarm.shiftName?.trimmingCharacters(in: .whitespacesAndNewlines), !shift.isEmpty {
      return shift
    }
    let firstPart = alarm.title
      .components(separatedBy: " · ")
      .first?
      .trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
    return firstPart
  }

  private func countdownText(for date: Date) -> Text {
    if copy.isChinese {
      return Text("\(date, style: .relative)后")
    }
    return Text("In \(date, style: .relative)")
  }

  private var resolvedDays: [ResolvedDay] { entry.resolvedDays(copy: copy) }

  // MARK: - Small Widget (.systemSmall)

  private var smallHeaderText: String {
    guard let alarm = entry.alarm else { return copy.text("widget.caption") }
    let prefix = dayPrefix(for: alarm.timestamp)
    let shift = shiftOrShortTitle(for: alarm)
    return shift.isEmpty ? "\(prefix) \(weekdayText(for: alarm.timestamp))" : "\(prefix) · \(shift)"
  }

  private var smallFace: some View {
    VStack(alignment: .leading, spacing: 0) {
      HStack(spacing: 5) {
        Image(systemName: "bell.fill")
          .font(.system(size: 10.5, weight: .bold))
        Text(smallHeaderText)
          .font(.system(size: 12, weight: .bold))
          .lineLimit(1)
      }
      .foregroundStyle(Color.white.opacity(0.90))

      Spacer(minLength: 4)

      if let alarm = entry.alarm {
        Text(timeText(for: alarm))
          .font(.system(size: 46, weight: .ultraLight))
          .monospacedDigit()
          .tracking(-1.5)
          .foregroundStyle(Color.white)
          .widgetAccentable()
          .minimumScaleFactor(0.55)
          .lineLimit(1)

        countdownText(for: alarm.timestamp)
          .font(.system(size: 12, weight: .bold))
          .foregroundStyle(Color.white.opacity(0.90))
          .lineLimit(1)
          .minimumScaleFactor(0.8)
          .padding(.top, 5)
      } else {
        Text("—")
          .font(.system(size: 44, weight: .ultraLight))
          .foregroundStyle(Color.white.opacity(0.85))
        Text(copy.text("widget.empty"))
          .font(.system(size: 12.5, weight: .bold))
          .foregroundStyle(Color.white.opacity(0.88))
          .lineLimit(1)
          .padding(.top, 4)
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    .padding(15)
  }

  // MARK: - Medium Widget (.systemMedium)

  private var mediumSubtitle: Text? {
    guard let alarm = entry.alarm else { return nil }
    if let second = entry.secondAlarm,
       calendar.isDate(second.timestamp, inSameDayAs: alarm.timestamp) {
      let again = copy.format("widget.again", timeText(for: second))
      if copy.isChinese {
        return Text("\(alarm.timestamp, style: .relative)后 · \(again)")
      }
      return Text("In \(alarm.timestamp, style: .relative) · \(again)")
    }
    return countdownText(for: alarm.timestamp)
  }

  private var mediumFace: some View {
    HStack(alignment: .center, spacing: 14) {
      VStack(alignment: .leading, spacing: 0) {
        HStack(spacing: 5) {
          Image(systemName: "bell.fill")
            .font(.system(size: 10.5, weight: .bold))
          Text(entry.alarm.map(relativeHeaderDate(for:)) ?? copy.text("widget.caption"))
            .font(.system(size: 12, weight: .bold))
            .lineLimit(1)
        }
        .foregroundStyle(theme.deep)

        Spacer(minLength: 4)

        Text(timeText(for: entry.alarm))
          .font(.system(size: 44, weight: .ultraLight))
          .monospacedDigit()
          .tracking(-1.5)
          .foregroundStyle(theme.accent)
          .widgetAccentable()
          .minimumScaleFactor(0.55)
          .lineLimit(1)

        if let alarm = entry.alarm {
          Text(alarm.title.isEmpty ? copy.text("widget.caption") : alarm.title)
            .font(.system(size: 13, weight: .bold))
            .foregroundStyle(theme.ink)
            .lineLimit(1)
            .padding(.top, 3)

          if let subtitle = mediumSubtitle {
            subtitle
              .font(.system(size: 11, weight: .semibold))
              .foregroundStyle(theme.ink2)
              .lineLimit(1)
              .minimumScaleFactor(0.8)
              .padding(.top, 2)
          }
        } else {
          Text(copy.text("widget.empty"))
            .font(.system(size: 13, weight: .bold))
            .foregroundStyle(theme.ink2)
            .lineLimit(1)
            .padding(.top, 4)
        }
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)

      VStack(alignment: .trailing, spacing: 6) {
        Text(copy.text("widget.next7Days"))
          .font(.system(size: 11, weight: .bold))
          .foregroundStyle(theme.ink3)
          .lineLimit(1)

        if resolvedDays.isEmpty {
          Text(copy.text("widget.noPlan"))
            .font(.system(size: 11, weight: .semibold))
            .foregroundStyle(theme.ink2)
            .frame(maxHeight: .infinity, alignment: .center)
        } else {
          RhythmScatterPlot(days: resolvedDays, theme: theme)
        }
      }
      .frame(width: 148)
      .frame(maxHeight: .infinity)
    }
    .padding(.horizontal, 16)
    .padding(.vertical, 14)
  }

  // MARK: - Large Widget (.systemLarge)

  private var largeHeroCaption: String {
    guard let alarm = entry.alarm else { return copy.text("widget.caption") }
    return "\(copy.text("widget.caption")) · \(relativeHeaderDate(for: alarm))"
  }

  private var largeFace: some View {
    let days14 = Array(resolvedDays.prefix(14))
    let workCount = days14.filter(\.ring).count
    let nextThree = Array(entry.upcoming.prefix(3))

    return VStack(alignment: .leading, spacing: 10) {
      // Top rounded-18 hero gradient banner
      HStack(alignment: .bottom, spacing: 8) {
        VStack(alignment: .leading, spacing: 3) {
          Text(largeHeroCaption)
            .font(.system(size: 11.5, weight: .bold))
            .foregroundStyle(Color.white.opacity(0.88))
            .lineLimit(1)

          Text(timeText(for: entry.alarm))
            .font(.system(size: 42, weight: .ultraLight))
            .monospacedDigit()
            .tracking(-1.5)
            .foregroundStyle(Color.white)
            .widgetAccentable()
            .minimumScaleFactor(0.6)
            .lineLimit(1)
        }

        Spacer(minLength: 4)

        VStack(alignment: .trailing, spacing: 2) {
          if let alarm = entry.alarm {
            Text(alarm.title.isEmpty ? copy.text("widget.caption") : alarm.title)
              .font(.system(size: 12, weight: .bold))
              .foregroundStyle(Color.white)
              .lineLimit(1)
            countdownText(for: alarm.timestamp)
              .font(.system(size: 11.5, weight: .semibold))
              .foregroundStyle(Color.white.opacity(0.82))
              .lineLimit(1)
              .minimumScaleFactor(0.8)
          } else {
            Text(copy.text("widget.empty"))
              .font(.system(size: 12, weight: .semibold))
              .foregroundStyle(Color.white.opacity(0.85))
              .lineLimit(1)
          }
        }
      }
      .padding(.horizontal, 14)
      .padding(.vertical, 11)
      .background {
        theme.heroGradient
          .overlay(alignment: .topTrailing) {
            OrbitRingsOverlay(size: 200, alpha: 0.22)
              .offset(x: 60, y: -80)
          }
      }
      .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))

      // Middle: 未来两周 + 7x2 mini circular calendar
      VStack(alignment: .leading, spacing: 7) {
        HStack {
          Text(copy.text("widget.twoWeeks"))
            .font(.system(size: 12, weight: .bold))
            .foregroundStyle(theme.ink)
          Spacer()
          if !days14.isEmpty {
            Text(copy.format("widget.workDays", workCount))
              .font(.system(size: 11.5, weight: .bold))
              .foregroundStyle(theme.ink2)
          }
        }

        if days14.isEmpty {
          Text(copy.text("widget.noPlan"))
            .font(.system(size: 11.5, weight: .semibold))
            .foregroundStyle(theme.ink2)
        } else {
          LazyVGrid(
            columns: Array(repeating: GridItem(.flexible(), spacing: 4), count: 7),
            spacing: 6
          ) {
            ForEach(days14) { day in
              Link(destination: calendarURL(for: day.date)) {
                VStack(spacing: 2.5) {
                  Text("\(day.dayNumber)")
                    .font(.system(size: 12.5, weight: .bold))
                    .monospacedDigit()
                    .foregroundStyle(day.isNext ? Color.white : (day.ring ? theme.deep : theme.ink3))
                    .frame(width: 30, height: 30)
                    .background(
                      Circle()
                        .fill(day.isNext ? theme.accent : (day.ring ? theme.fill : .clear))
                        .widgetAccentable(day.isNext)
                    )
                    .overlay(
                      Circle()
                        .strokeBorder(
                          day.isToday ? (day.isNext ? Color.white.opacity(0.65) : theme.accent) : .clear,
                          lineWidth: 1.5
                        )
                    )

                  Text(day.shortLabel)
                    .font(.system(size: 9.5, weight: .bold))
                    .foregroundStyle(day.ring ? theme.ink2 : theme.ink3)
                    .lineLimit(1)
                    .minimumScaleFactor(0.75)
                }
                .frame(maxWidth: .infinity)
                .contentShape(Rectangle())
              }
              .accessibilityLabel(copy.format("widget.openDay", day.date))
            }
          }
        }
      }

      Spacer(minLength: 0)

      // Bottom: hairline-separated list of next 3 alarms
      VStack(spacing: 0) {
        Rectangle()
          .fill(theme.line)
          .frame(height: 0.75)

        if nextThree.isEmpty {
          Text(copy.text("widget.empty"))
            .font(.system(size: 12, weight: .semibold))
            .foregroundStyle(theme.ink2)
            .frame(maxWidth: .infinity, alignment: .center)
            .padding(.vertical, 12)
        } else {
          ForEach(Array(nextThree.enumerated()), id: \.offset) { index, item in
            HStack(spacing: 8) {
              Text(timeText(for: item))
                .font(.system(size: 17, weight: .light))
                .monospacedDigit()
                .foregroundStyle(theme.ink)
                .frame(width: 52, alignment: .leading)
                .minimumScaleFactor(0.75)
                .lineLimit(1)

              Text(item.title.isEmpty ? copy.text("widget.caption") : item.title)
                .font(.system(size: 12, weight: .bold))
                .foregroundStyle(theme.ink)
                .lineLimit(1)

              Spacer(minLength: 4)

              Text(dateWithWeekday(for: item))
                .font(.system(size: 11, weight: .semibold))
                .foregroundStyle(theme.ink2)
                .lineLimit(1)
            }
            .padding(.vertical, 5)
            .padding(.horizontal, 2)

            if index < nextThree.count - 1 {
              Rectangle()
                .fill(theme.line)
                .frame(height: 0.75)
            }
          }
        }
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    .padding(.horizontal, 14)
    .padding(.vertical, 12)
  }

  // MARK: - Lock Screen Accessories

  private func circularProgress(for alarm: PlannedAlarm) -> Double {
    let remaining = max(0, alarm.timestamp.timeIntervalSince(entry.date))
    return min(max(1.0 - (remaining / 86400.0), 0.12), 0.96)
  }

  private func inlineSummary(for alarm: PlannedAlarm) -> String {
    let daysAway = calendar.dateComponents(
      [.day],
      from: calendar.startOfDay(for: entry.date),
      to: calendar.startOfDay(for: alarm.timestamp)
    ).day ?? 0
    let datePart = (daysAway >= 0 && daysAway < 7)
      ? weekdayText(for: alarm.timestamp)
      : (alarm.date ?? alarm.timestamp.formatted(.dateTime.month(.abbreviated).day().locale(copy.locale)))
    let shift = shiftOrShortTitle(for: alarm)
    return shift.isEmpty
      ? "\(datePart) \(timeText(for: alarm))"
      : "\(datePart) \(timeText(for: alarm)) \(shift)"
  }

  private var rectangularSubtitle: String {
    guard let alarm = entry.alarm else { return copy.text("widget.empty") }
    if let second = entry.secondAlarm, second.calendarDate == alarm.calendarDate {
      let shift = shiftOrShortTitle(for: alarm)
      let again = copy.format("widget.again", timeText(for: second))
      return shift.isEmpty ? again : "\(shift) · \(again)"
    }
    return alarm.title.isEmpty ? copy.text("widget.caption") : alarm.title
  }

  @ViewBuilder private var lockScreenFace: some View {
    switch family {
    case .accessoryCircular:
      ZStack {
        AccessoryWidgetBackground()
        if let alarm = entry.alarm {
          let progress = circularProgress(for: alarm)
          Circle()
            .stroke(Color.primary.opacity(0.24), lineWidth: 4.5)
            .padding(3)
          Circle()
            .trim(from: 0, to: progress)
            .stroke(Color.primary, style: StrokeStyle(lineWidth: 4.5, lineCap: .round))
            .rotationEffect(.degrees(-90))
            .padding(3)
            .widgetAccentable()

          VStack(spacing: 0.5) {
            Text(timeText(for: alarm))
              .font(.system(size: 13.5, weight: .bold))
              .monospacedDigit()
              .minimumScaleFactor(0.6)
              .lineLimit(1)
            let shift = shiftOrShortTitle(for: alarm)
            if !shift.isEmpty {
              Text(shift)
                .font(.system(size: 9, weight: .semibold))
                .opacity(0.8)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
            }
          }
          .padding(.horizontal, 7)
        } else {
          Image(systemName: "alarm")
            .font(.system(size: 20, weight: .medium))
        }
      }

    case .accessoryRectangular:
      VStack(alignment: .leading, spacing: 1) {
        HStack(spacing: 4) {
          Image(systemName: "bell.fill")
            .font(.system(size: 9.5, weight: .bold))
          if let alarm = entry.alarm {
            Text("\(copy.text("widget.brand")) · \(dayPrefix(for: alarm.timestamp))")
              .lineLimit(1)
          } else {
            Text(copy.text("widget.brand"))
              .lineLimit(1)
          }
        }
        .font(.system(size: 11, weight: .bold))
        .opacity(0.85)

        Text(timeText(for: entry.alarm))
          .font(.system(size: 26, weight: .semibold))
          .monospacedDigit()
          .minimumScaleFactor(0.65)
          .lineLimit(1)
          .widgetAccentable()

        Text(rectangularSubtitle)
          .font(.system(size: 11, weight: .medium))
          .opacity(0.8)
          .minimumScaleFactor(0.72)
          .lineLimit(1)
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)

    case .accessoryInline:
      if let alarm = entry.alarm {
        Label {
          Text(inlineSummary(for: alarm))
        } icon: {
          Image(systemName: "bell.fill")
        }
      } else {
        Label(copy.text("widget.empty"), systemImage: "bell.slash")
      }

    default:
      smallFace
    }
  }

  // MARK: - Root Composition

  @ViewBuilder private var content: some View {
    switch family {
    case .systemSmall: smallFace
    case .systemMedium: mediumFace
    case .systemLarge: largeFace
    case .accessoryCircular, .accessoryRectangular, .accessoryInline: lockScreenFace
    default: smallFace
    }
  }

  private var smallSurface: LinearGradient {
    if colorScheme == .dark {
      return LinearGradient(
        colors: [RGBColor(hex: "#1D1814").color, RGBColor(hex: "#2A211C").color],
        startPoint: .topLeading,
        endPoint: .bottomTrailing
      )
    }
    return theme.heroGradient
  }

  @ViewBuilder private var widgetSurface: some View {
    if family == .systemSmall {
      smallSurface
        .overlay(alignment: .bottomTrailing) {
          OrbitRingsOverlay(size: 220, alpha: colorScheme == .dark ? 0.12 : 0.22)
            .offset(x: 90, y: 110)
        }
        .clipped()
    } else {
      theme.card
    }
  }

  var body: some View {
    content
      .environment(\.locale, copy.locale)
      .widgetURL(isAccessory ? URL(string: "zhouerfuqi:///") : calendarURL(for: entry.alarm?.calendarDate))
      .accessibilityElement(children: family == .systemLarge ? .contain : .combine)
      .modifier(WidgetBackground(isAccessory: isAccessory) { widgetSurface })
  }
}

// MARK: - Dedicated Rhythm and Workday Widgets

private enum RhythmScope {
  case week
  case fortnight

  var titleKey: String { self == .week ? "widget.week" : "widget.twoWeeks" }
  var kind: String { self == .week ? "TillMornWeeklyRhythm" : "TillMornFortnightRhythm" }
}

private struct SmallRhythmView: View {
  let entry: NextAlarmEntry
  let scope: RhythmScope
  @Environment(\.colorScheme) private var colorScheme
  @Environment(\.widgetRenderingMode) private var renderingMode
  private let copy = WidgetLocalization()

  var body: some View {
    let theme = WidgetTheme(accentHex: entry.accent, colorScheme: colorScheme)
    let compact = scope == .fortnight
    let days = entry.resolvedDays(copy: copy)
    let heading = renderingMode == .fullColor ? theme.deep : Color.primary
    VStack(alignment: .leading, spacing: compact ? 5 : 8) {
      HStack(spacing: 4) {
        Text(copy.text(scope.titleKey))
          .font(.system(size: 13, weight: .bold))
          .foregroundStyle(heading)
          .lineLimit(1)
          .minimumScaleFactor(0.75)
          .layoutPriority(1)
        if scope == .week, days.count >= 7 {
          let work = days.prefix(7).filter(\.ring).count
          Spacer(minLength: 0)
          Text(copy.format("widget.weekCount", work, 7 - work))
            .font(.system(size: 10, weight: .semibold))
            .foregroundStyle(renderingMode == .fullColor ? theme.ink2 : Color.primary.opacity(0.85))
            .lineLimit(1)
            .minimumScaleFactor(0.65)
        }
      }

      if days.isEmpty {
        Text(copy.text("widget.noPlan"))
          .font(.system(size: 11, weight: .semibold))
          .foregroundStyle(heading)
          .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .center)
      } else {
        RhythmScatterPlot(days: days, theme: theme, compact: compact)
        if compact, days.count > 7 {
          RhythmScatterPlot(days: Array(days.dropFirst(7)), theme: theme, compact: true)
        }
      }
    }
    .padding(compact ? 11 : 14)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    .environment(\.locale, copy.locale)
    .widgetURL(calendarURL())
    .modifier(WidgetBackground(isAccessory: false) { theme.card })
  }
}

private struct WorkDaysView: View {
  let entry: NextAlarmEntry
  private let copy = WidgetLocalization()

  var body: some View {
    let week = Array(entry.resolvedDays(copy: copy).prefix(7))
    let workCount = week.filter(\.ring).count
    ZStack {
      AccessoryWidgetBackground()
      ForEach(0..<7, id: \.self) { index in
        Circle()
          .trim(from: Double(index) / 7, to: (Double(index) + 0.73) / 7)
          .stroke(Color.primary.opacity(index < week.count && week[index].ring ? 1 : 0.27),
                  style: StrokeStyle(lineWidth: 3, lineCap: .round))
          .rotationEffect(.degrees(-90))
          .padding(4)
      }

      VStack(spacing: 0) {
        Text(week.isEmpty ? "—" : "\(workCount)")
          .font(.system(size: 20, weight: .bold))
          .monospacedDigit()
          .widgetAccentable()
        Text(copy.text("widget.workDaysShort"))
          .font(.system(size: 8.5, weight: .semibold))
          .lineLimit(1)
          .minimumScaleFactor(0.7)
      }
      .padding(.horizontal, 8)
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(week.isEmpty ? copy.text("widget.noPlan") : copy.format("widget.workDays", workCount))
    .environment(\.locale, copy.locale)
    .widgetURL(calendarURL())
    .modifier(WidgetBackground(isAccessory: true) { Color.clear })
  }
}

private extension RhythmScope {
  @MainActor
  func configuration() -> some WidgetConfiguration {
    let copy = WidgetLocalization()
    return StaticConfiguration(kind: kind, provider: NextAlarmProvider()) { entry in
      SmallRhythmView(entry: entry, scope: self)
    }
    .configurationDisplayName(copy.text(titleKey))
    .description(copy.text(self == .week ? "widget.weekDescription" : "widget.fortnightDescription"))
    .supportedFamilies([.systemSmall])
    .disableDefaultMarginsIfAvailable()
  }
}

private struct WeeklyRhythmWidget: Widget {
  var body: some WidgetConfiguration { RhythmScope.week.configuration() }
}

private struct FortnightRhythmWidget: Widget {
  var body: some WidgetConfiguration { RhythmScope.fortnight.configuration() }
}

private struct WorkDaysWidget: Widget {
  var body: some WidgetConfiguration {
    let copy = WidgetLocalization()
    return StaticConfiguration(kind: "TillMornWorkDays", provider: NextAlarmProvider()) { entry in
      WorkDaysView(entry: entry)
    }
    .configurationDisplayName(copy.text("widget.workDaysName"))
    .description(copy.text("widget.workDaysDescription"))
    .supportedFamilies([.accessoryCircular])
    .disableDefaultMarginsIfAvailable()
  }
}

// MARK: - Availability Wrappers

private struct WidgetBackground<Background: View>: ViewModifier {
  let isAccessory: Bool
  @ViewBuilder let background: () -> Background

  @ViewBuilder
  func body(content: Content) -> some View {
    if #available(iOSApplicationExtension 17.0, *) {
      content.containerBackground(for: .widget) {
        if isAccessory {
          Color.clear
        } else {
          background()
        }
      }
    } else if isAccessory {
      content
    } else {
      content.background(background())
    }
  }
}

private extension WidgetConfiguration {
  func disableDefaultMarginsIfAvailable() -> some WidgetConfiguration {
    if #available(iOSApplicationExtension 17.0, *) {
      return contentMarginsDisabled()
    } else {
      return self
    }
  }
}

// MARK: - Entry Point

struct NextAlarmWidget: Widget {
  var body: some WidgetConfiguration {
    let copy = WidgetLocalization()
    return StaticConfiguration(kind: "ZhouerfuqiNextAlarm", provider: NextAlarmProvider()) { entry in
      NextAlarmView(entry: entry)
    }
    .configurationDisplayName(copy.text("widget.name"))
    .description(copy.text("widget.description"))
    .supportedFamilies([
      .systemSmall, .systemMedium, .systemLarge,
      .accessoryCircular, .accessoryRectangular, .accessoryInline,
    ])
    .disableDefaultMarginsIfAvailable()
  }
}

@main
struct TillMornWidgets: WidgetBundle {
  var body: some Widget {
    NextAlarmWidget()
    WeeklyRhythmWidget()
    FortnightRhythmWidget()
    WorkDaysWidget()
    if #available(iOSApplicationExtension 26.0, *) {
      ZfAlarmSnoozeActivity()
    }
  }
}

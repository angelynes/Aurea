#if os(iOS)
import SwiftUI
import WidgetKit

struct LockProvider: TimelineProvider {
    func placeholder(in context: Context) -> AureaEntry { .preview() }

    func getSnapshot(in context: Context, completion: @escaping (AureaEntry) -> Void) {
        if context.isPreview { completion(.preview()); return }
        Task { completion(await AureaTimeline.entries(section: .overview).first ?? .preview()) }
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<AureaEntry>) -> Void) {
        Task { completion(await AureaTimeline.timeline(section: .overview)) }
    }
}

/// Lock Screen: how many to-dos are left and what's next.
struct AureaLockWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "AureaLock", provider: LockProvider()) { entry in
            LockWidgetView(entry: entry)
                .containerBackground(for: .widget) { Color.clear }
                .widgetURL(URL(string: "aurea-widget://today"))
        }
        .configurationDisplayName("Aurea at a glance")
        .description("Tasks left and what's next.")
        .supportedFamilies([.accessoryCircular, .accessoryRectangular, .accessoryInline])
    }
}

struct LockWidgetView: View {
    let entry: AureaEntry
    @Environment(\.widgetFamily) private var family

    private var model: TodayModel { entry.model }
    private var upNext: ScheduleRow? { model.current ?? model.next }

    var body: some View {
        if entry.blocker != nil {
            switch family {
            case .accessoryInline: Text("Aurea: sign in")
            default: Image(systemName: "sparkle").font(.title3)
            }
        } else {
            switch family {
            case .accessoryCircular: circular
            case .accessoryInline: inline
            default: rectangular
            }
        }
    }

    private var circular: some View {
        Gauge(value: model.progress) {
            Image(systemName: "sparkle")
        } currentValueLabel: {
            Text("\(model.tasksLeft)").font(.system(size: 17, weight: .semibold, design: .serif))
        }
        .gaugeStyle(.accessoryCircularCapacity)
    }

    private var inline: some View {
        if let row = upNext {
            return Text("\(model.tasksLeft) to do · \(row.timeLabel) \(row.title)")
        }
        return Text(model.tasksLeft == 0 ? "All clear today ✦" : "\(model.tasksLeft) to do today")
    }

    private var rectangular: some View {
        VStack(alignment: .leading, spacing: 1) {
            if let row = upNext {
                Text(row.id == model.current?.id ? "Now" : row.timeLabel)
                    .font(.system(size: 12, weight: .semibold))
                    .widgetAccentable()
                Text(row.title).font(.system(size: 15, weight: .regular, design: .serif)).lineLimit(1)
            } else {
                Text(model.weekdayTitle).font(.system(size: 12, weight: .semibold)).widgetAccentable()
                Text(model.tasks.first?.title ?? "Nothing waiting ✦").font(.system(size: 15, design: .serif)).lineLimit(1)
            }
            Text(summary).font(.system(size: 12)).foregroundStyle(.secondary).lineLimit(1)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private var summary: String {
        let routinesLeft = model.habits.filter { !$0.done }.count
        var parts = ["\(model.tasksLeft) to do"]
        if routinesLeft > 0 { parts.append("\(routinesLeft) routine\(routinesLeft == 1 ? "" : "s")") }
        return parts.joined(separator: " · ")
    }
}
#endif

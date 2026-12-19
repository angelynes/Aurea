import SwiftUI
import WidgetKit

@main
struct AureaWidgetBundle: WidgetBundle {
    var body: some Widget {
        AureaTodayWidget()
        #if os(iOS)
        AureaLockWidget()
        #endif
    }
}

// MARK: - Timeline

struct AureaEntry: TimelineEntry {
    let date: Date
    let model: TodayModel
    let section: WidgetSection
    /// Shown instead of the planner when there's nothing to show (signed out, not set up…).
    let blocker: String?
    /// True when showing the last saved copy because the cloud couldn't be reached.
    let offline: Bool

    static func preview(_ section: WidgetSection = .overview) -> AureaEntry {
        AureaEntry(date: Date(), model: .placeholder(), section: section, blocker: nil, offline: false)
    }
}

enum AureaTimeline {
    /// One entry now and one every 15 minutes for the next two hours, each worked out for its
    /// own time, so "now" and "next" move along without a fetch. The widget refetches after.
    static func entries(section: WidgetSection) async -> [AureaEntry] {
        let now = Date()
        guard AureaConfig.isConfigured else {
            return [AureaEntry(date: now, model: .placeholder(), section: section, blocker: "Add your Supabase key in AureaConfig.swift, then rebuild.", offline: false)]
        }
        guard AureaClient.shared.isSignedIn else {
            return [AureaEntry(date: now, model: .placeholder(), section: section, blocker: "Open Aurea Widgets to sign in.", offline: false)]
        }
        let (snapshot, error) = await AureaStore.latest()
        guard let snapshot else {
            let message = (error as? AureaError)?.errorDescription ?? "Couldn't reach Aurea. Pull to refresh in the app."
            return [AureaEntry(date: now, model: .placeholder(), section: section, blocker: message, offline: false)]
        }
        let quarter = 15 * 60.0
        let firstStep = (floor(now.timeIntervalSince1970 / quarter) + 1) * quarter
        let dates = [now] + (0..<8).map { Date(timeIntervalSince1970: firstStep + Double($0) * quarter) }
        return dates.map { date in
            AureaEntry(date: date, model: TodayModel(snapshot: snapshot, now: date), section: section, blocker: nil, offline: error != nil)
        }
    }

    static func timeline(section: WidgetSection) async -> Timeline<AureaEntry> {
        let entries = await entries(section: section)
        let refresh = Date().addingTimeInterval(entries.count > 1 ? 30 * 60 : 10 * 60)
        return Timeline(entries: entries, policy: .after(refresh))
    }
}

struct TodayProvider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> AureaEntry { .preview() }

    func snapshot(for configuration: TodayWidgetIntent, in context: Context) async -> AureaEntry {
        if context.isPreview { return .preview(configuration.section) }
        return await AureaTimeline.entries(section: configuration.section).first ?? .preview(configuration.section)
    }

    func timeline(for configuration: TodayWidgetIntent, in context: Context) async -> Timeline<AureaEntry> {
        await AureaTimeline.timeline(section: configuration.section)
    }
}

// MARK: - Home Screen / desktop widget

struct AureaTodayWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "AureaToday", intent: TodayWidgetIntent.self, provider: TodayProvider()) { entry in
            TodayWidgetView(entry: entry)
                .containerBackground(for: .widget) { AureaTheme.background }
                .widgetURL(URL(string: "aurea-widget://today"))
        }
        .configurationDisplayName("Aurea")
        .description("Today's tasks, schedule, routines and menu. Long-press and choose Edit Widget to pick a section.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .systemExtraLarge])
    }
}

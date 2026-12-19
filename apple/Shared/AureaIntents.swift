import AppIntents
import WidgetKit

// Buttons in the widgets run these. They save to the cloud, then the widget redraws.

struct ToggleTaskIntent: AppIntent {
    static let title: LocalizedStringResource = "Check off task"
    static let isDiscoverable = false

    @Parameter(title: "Task") var taskId: String
    @Parameter(title: "Day") var day: String

    init() {}
    init(taskId: String, day: String) {
        self.taskId = taskId
        self.day = day
    }

    func perform() async throws -> some IntentResult {
        try await AureaStore.perform(.toggleTask(id: taskId, day: day))
        return .result()
    }
}

struct ToggleHabitIntent: AppIntent {
    static let title: LocalizedStringResource = "Check off routine"
    static let isDiscoverable = false

    @Parameter(title: "Routine") var habitId: String
    @Parameter(title: "Day") var day: String

    init() {}
    init(habitId: String, day: String) {
        self.habitId = habitId
        self.day = day
    }

    func perform() async throws -> some IntentResult {
        try await AureaStore.perform(.toggleHabit(id: habitId, day: day))
        return .result()
    }
}

struct ToggleGroceryIntent: AppIntent {
    static let title: LocalizedStringResource = "Check off grocery"
    static let isDiscoverable = false

    @Parameter(title: "Item") var key: String
    @Parameter(title: "Added by hand") var manualId: String?
    @Parameter(title: "Week") var weekStart: String

    init() {}
    init(row: GroceryRow, weekStart: String) {
        self.key = row.key
        self.manualId = row.manualId
        self.weekStart = weekStart
    }

    func perform() async throws -> some IntentResult {
        try await AureaStore.perform(.toggleGrocery(key: key, manualId: manualId, weekStart: weekStart))
        return .result()
    }
}

// MARK: - Widget settings (long-press the widget → Edit Widget)

enum WidgetSection: String, AppEnum {
    case overview, tasks, schedule, habits, kitchen

    static let typeDisplayRepresentation: TypeDisplayRepresentation = "Section"
    static let caseDisplayRepresentations: [WidgetSection: DisplayRepresentation] = [
        .overview: "Today overview",
        .tasks: "To do",
        .schedule: "Schedule",
        .habits: "Routines",
        .kitchen: "Menu & groceries",
    ]
}

struct TodayWidgetIntent: WidgetConfigurationIntent {
    static let title: LocalizedStringResource = "Aurea"
    static let description = IntentDescription("Choose what this widget shows.")

    @Parameter(title: "Show", default: .overview) var section: WidgetSection

    init() {}
    init(section: WidgetSection) { self.section = section }
}

import AppIntents

enum AddKind: String, AppEnum, Identifiable {
    case task, grocery

    var id: String { rawValue }

    static let typeDisplayRepresentation: TypeDisplayRepresentation = "List"
    static let caseDisplayRepresentations: [AddKind: DisplayRepresentation] = [
        .task: "Today's tasks",
        .grocery: "Groceries",
    ]
}

/// "Hey Siri, add to Aurea", the Shortcuts app, or the Action button: adds a task for today
/// or a grocery without opening anything.
struct AddToAureaIntent: AppIntent {
    static let title: LocalizedStringResource = "Add to Aurea"
    static let description = IntentDescription("Adds a task for today or an item to your grocery list.")

    @Parameter(title: "What", requestValueDialog: "What should I add?")
    var text: String

    @Parameter(title: "To", default: .task)
    var kind: AddKind

    static var parameterSummary: some ParameterSummary {
        Summary("Add \(\.$text) to \(\.$kind)")
    }

    init() {}

    func perform() async throws -> some IntentResult & ProvidesDialog {
        let day = PlannerClock(settings: SnapshotCache.load()?["settings"] as? JSONObject).todayKey
        try await AureaStore.perform(kind == .task ? .addTask(title: text, day: day) : .addGrocery(name: text))
        return .result(dialog: "Added \(text) to \(kind == .task ? "today" : "groceries").")
    }
}

struct AureaShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: AddToAureaIntent(),
            phrases: ["Add to \(.applicationName)", "Add a task in \(.applicationName)"],
            shortTitle: "Add to Aurea",
            systemImageName: "plus.circle"
        )
        AppShortcut(
            intent: AddGroceryIntent(),
            phrases: ["Add to my \(.applicationName) groceries", "Add groceries in \(.applicationName)"],
            shortTitle: "Add grocery",
            systemImageName: "cart"
        )
    }
}

/// Same as Add to Aurea, straight to the grocery list.
struct AddGroceryIntent: AppIntent {
    static let title: LocalizedStringResource = "Add grocery to Aurea"

    @Parameter(title: "Item", requestValueDialog: "What do you need?")
    var text: String

    init() {}

    func perform() async throws -> some IntentResult & ProvidesDialog {
        try await AureaStore.perform(.addGrocery(name: text))
        return .result(dialog: "Added \(text) to groceries.")
    }
}

import Foundation

// MARK: - Rows the app and widgets show

struct TaskRow: Identifiable, Hashable {
    let id: String
    let title: String
    let categoryName: String?
    let colorHex: String?
    let overdue: Bool
    let done: Bool
}

struct ScheduleRow: Identifiable, Hashable {
    enum Kind: String { case task, habit, meal, event }
    let id: String
    let title: String
    let kind: Kind
    /// Minutes after midnight; -1 for all-day events.
    let start: Int
    let end: Int
    let done: Bool
    let colorHex: String?
    /// The task or routine to check off, for task and habit rows.
    let targetId: String?

    var isAllDay: Bool { start < 0 }
    var timeLabel: String { isAllDay ? "All day" : PlannerFormat.time(start) }
}

struct HabitRow: Identifiable, Hashable {
    let id: String
    let name: String
    let colorHex: String
    let done: Bool
    let timeLabel: String?
}

struct MealRow: Identifiable, Hashable {
    let id: String
    let slotLabel: String
    let title: String
    let timeLabel: String?
}

struct GroceryRow: Identifiable, Hashable {
    var id: String { key }
    let key: String
    let name: String
    let amount: String?
    let checked: Bool
    let manualId: String?
}

/// Everything Today shows, worked out the same way as the web app's Today page.
struct TodayModel {
    var dayKey: String
    var weekdayTitle: String
    var dateTitle: String
    var nowMinutes: Int
    var weekStart: String
    var tasks: [TaskRow]
    var schedule: [ScheduleRow]
    var habits: [HabitRow]
    var meals: [MealRow]
    var groceries: [GroceryRow]
    var progressDone: Int
    var progressTotal: Int

    var tasksLeft: Int { tasks.filter { !$0.done }.count }
    var progress: Double { progressTotal == 0 ? 0 : Double(progressDone) / Double(progressTotal) }
    var groceriesLeft: [GroceryRow] { groceries.filter { !$0.checked } }

    /// Schedule items that haven't ended yet (all-day ones stay), soonest first.
    var upcoming: [ScheduleRow] {
        schedule.filter { $0.isAllDay || max($0.end, $0.start) >= nowMinutes }
    }

    /// The item happening right now, if any.
    var current: ScheduleRow? {
        schedule.first { !$0.isAllDay && $0.start <= nowMinutes && nowMinutes < $0.end }
    }

    /// The next item that hasn't started yet.
    var next: ScheduleRow? {
        schedule.first { !$0.isAllDay && $0.start > nowMinutes }
    }

    static func placeholder(now: Date = Date()) -> TodayModel {
        let clock = PlannerClock(settings: nil, now: now)
        return TodayModel(
            dayKey: clock.todayKey, weekdayTitle: clock.weekdayTitle, dateTitle: clock.dateTitle, nowMinutes: 9 * 60,
            weekStart: clock.todayKey,
            tasks: [
                TaskRow(id: "1", title: "Send portfolio link", categoryName: "Work", colorHex: "#CADBE6", overdue: true, done: false),
                TaskRow(id: "2", title: "Call the dentist", categoryName: "Personal", colorHex: "#E8D3DF", overdue: false, done: false),
                TaskRow(id: "3", title: "Water the plants", categoryName: "Home", colorHex: "#CFE0CC", overdue: false, done: false),
            ],
            schedule: [
                ScheduleRow(id: "a", title: "Standup", kind: .event, start: 9 * 60, end: 9 * 60 + 30, done: false, colorHex: "#E3DEEC", targetId: nil),
                ScheduleRow(id: "b", title: "Gym", kind: .habit, start: 18 * 60, end: 19 * 60, done: false, colorHex: "#E9D7AE", targetId: nil),
            ],
            habits: [
                HabitRow(id: "h1", name: "Morning routine", colorHex: "#E9D7AE", done: true, timeLabel: nil),
                HabitRow(id: "h2", name: "Read", colorHex: "#D9CFEA", done: false, timeLabel: nil),
            ],
            meals: [MealRow(id: "m", slotLabel: "Dinner", title: "Soy garlic chicken", timeLabel: nil)],
            groceries: [GroceryRow(key: "g", name: "Eggs", amount: nil, checked: false, manualId: "g")],
            progressDone: 1, progressTotal: 5
        )
    }
}

// MARK: - Building Today from the planner

extension TodayModel {
    init(snapshot: JSONObject, now: Date = Date()) {
        let settings = snapshot["settings"] as? JSONObject
        let clock = PlannerClock(settings: settings, now: now)
        let today = clock.todayKey
        let weekStartsMonday = (settings?["weekStartsMonday"] as? Bool) ?? false

        let categories = objects(snapshot["categories"])
        var categoryById: [String: JSONObject] = [:]
        for category in categories { if let id = category["id"] as? String { categoryById[id] = category } }
        let categoryOrder = categories.compactMap { $0["id"] as? String }

        // Tasks: everything that happens today, plus unfinished one-offs from earlier days.
        let allTasks = objects(snapshot["tasks"])
        let visible = allTasks.filter { task in
            let overdue = PlannerRules.isOverdue(task, today: today)
            return PlannerRules.taskOccurs(task, on: today) || overdue
        }
        let unscheduled = visible
            .filter { ($0["scheduledTime"] as? String ?? "").isEmpty }
            .filter { !PlannerRules.taskDone($0, on: today) }
            .sorted { a, b in
                let overdueA = PlannerRules.isOverdue(a, today: today), overdueB = PlannerRules.isOverdue(b, today: today)
                if overdueA != overdueB { return overdueA }
                let catA = categoryOrder.firstIndex(of: a["categoryId"] as? String ?? "") ?? Int.max
                let catB = categoryOrder.firstIndex(of: b["categoryId"] as? String ?? "") ?? Int.max
                if catA != catB { return catA < catB }
                return number(a["order"]) < number(b["order"])
            }
        let taskRows = unscheduled.compactMap { task -> TaskRow? in
            guard let id = task["id"] as? String else { return nil }
            let category = categoryById[task["categoryId"] as? String ?? ""]
            return TaskRow(
                id: id,
                title: task["title"] as? String ?? "Untitled",
                categoryName: category?["name"] as? String,
                colorHex: category?["color"] as? String,
                overdue: PlannerRules.isOverdue(task, today: today),
                done: false
            )
        }

        // Routines.
        let completions = snapshot["habitCompletions"] as? JSONObject ?? [:]
        let dayHabits = objects(snapshot["habits"]).filter { PlannerRules.habitOccurs($0, on: today) }
        func habitDone(_ id: String) -> Bool { strings(completions[id]).contains(today) }
        let habitRows = dayHabits
            .sorted { (minutes($0["scheduledTime"]) ?? Int.max) < (minutes($1["scheduledTime"]) ?? Int.max) }
            .compactMap { habit -> HabitRow? in
                guard let id = habit["id"] as? String else { return nil }
                return HabitRow(
                    id: id,
                    name: habit["name"] as? String ?? "Routine",
                    colorHex: habit["color"] as? String ?? "#E9D7AE",
                    done: habitDone(id),
                    timeLabel: minutes(habit["scheduledTime"]).map(PlannerFormat.time)
                )
            }

        // Kitchen.
        let kitchen = snapshot["kitchen"] as? JSONObject ?? [:]
        let recipes = objects(kitchen["recipes"])
        var recipeById: [String: JSONObject] = [:]
        for recipe in recipes { if let id = recipe["id"] as? String { recipeById[id] = recipe } }
        let labels = kitchen["mealLabels"] as? JSONObject ?? [:]
        func slotLabel(_ slot: String) -> String {
            if let custom = labels[slot] as? String, !custom.trimmingCharacters(in: .whitespaces).isEmpty { return custom }
            return PlannerRules.defaultSlotLabels[slot] ?? slot.capitalized
        }
        func mealTitle(_ meal: JSONObject) -> String {
            if let recipeId = meal["recipeId"] as? String, let title = recipeById[recipeId]?["title"] as? String { return title }
            return meal["title"] as? String ?? "Meal"
        }
        let todaysMeals = objects(kitchen["meals"]).filter { ($0["date"] as? String) == today }
        var mealRows = todaysMeals.map { meal -> (Int, Int, MealRow) in
            let slot = meal["slot"] as? String ?? "dinner"
            return (PlannerRules.slotOrder(slot), minutes(meal["time"]) ?? Int.max,
                    MealRow(id: meal["id"] as? String ?? UUID().uuidString, slotLabel: slotLabel(slot), title: mealTitle(meal), timeLabel: minutes(meal["time"]).map(PlannerFormat.time)))
        }
        let restaurants = Dictionary(objects(kitchen["restaurants"]).compactMap { place -> (String, String)? in
            guard let id = place["id"] as? String else { return nil }
            return (id, place["name"] as? String ?? "a restaurant")
        }, uniquingKeysWith: { first, _ in first })
        for visit in objects(kitchen["visits"]) where (visit["date"] as? String) == today {
            let slot = visit["slot"] as? String ?? "dinner"
            let place = restaurants[visit["restaurantId"] as? String ?? ""] ?? "a restaurant"
            mealRows.append((PlannerRules.slotOrder(slot), minutes(visit["time"]) ?? Int.max,
                             MealRow(id: visit["id"] as? String ?? UUID().uuidString, slotLabel: slotLabel(slot), title: "At \(place)", timeLabel: minutes(visit["time"]).map(PlannerFormat.time))))
        }
        mealRows.sort { $0.0 != $1.0 ? $0.0 < $1.0 : $0.1 < $1.1 }

        // Schedule: timed tasks, routines and meals, plus calendar events.
        var schedule: [ScheduleRow] = []
        for task in allTasks where PlannerRules.taskOccurs(task, on: today) {
            guard let id = task["id"] as? String, let start = minutes(task["scheduledTime"]) else { continue }
            let duration = Int(number(task["durationMinutes"]))
            let category = categoryById[task["categoryId"] as? String ?? ""]
            schedule.append(ScheduleRow(id: "task-\(id)", title: task["title"] as? String ?? "Untitled", kind: .task, start: start, end: start + duration,
                                        done: PlannerRules.taskDone(task, on: today), colorHex: category?["color"] as? String, targetId: id))
        }
        for habit in dayHabits {
            guard let id = habit["id"] as? String, let start = minutes(habit["scheduledTime"]) else { continue }
            let duration = Int(number(habit["durationMinutes"]))
            schedule.append(ScheduleRow(id: "habit-\(id)", title: habit["name"] as? String ?? "Routine", kind: .habit, start: start, end: start + duration,
                                        done: habitDone(id), colorHex: habit["color"] as? String ?? "#E9D7AE", targetId: id))
        }
        for meal in todaysMeals {
            guard let start = minutes(meal["time"]) else { continue }
            let recipeMinutes = Int(number(recipeById[meal["recipeId"] as? String ?? ""]?["minutes"]))
            schedule.append(ScheduleRow(id: "meal-\(meal["id"] as? String ?? UUID().uuidString)", title: mealTitle(meal), kind: .meal, start: start,
                                        end: start + max(recipeMinutes, 30), done: false, colorHex: "#CFE0CC", targetId: nil))
        }
        for event in objects(snapshot["externalEvents"]) {
            guard let startText = event["start"] as? String else { continue }
            let title = event["title"] as? String ?? "Event"
            let id = "event-\(event["id"] as? String ?? UUID().uuidString)"
            if (event["isAllDay"] as? Bool) == true || startText.count == 10 {
                if String(startText.prefix(10)) == today {
                    schedule.append(ScheduleRow(id: id, title: title, kind: .event, start: -1, end: -1, done: false, colorHex: "#E3DEEC", targetId: nil))
                }
                continue
            }
            guard let startDate = PlannerFormat.parseISO(startText), clock.dayKey(startDate) == today else { continue }
            let start = clock.minutes(startDate)
            var end = start
            if let endText = event["end"] as? String, let endDate = PlannerFormat.parseISO(endText) {
                end = start + max(0, Int(endDate.timeIntervalSince(startDate) / 60))
            }
            schedule.append(ScheduleRow(id: id, title: title, kind: .event, start: start, end: end, done: false, colorHex: "#E3DEEC", targetId: nil))
        }
        schedule.sort { $0.start != $1.start ? $0.start < $1.start : $0.title < $1.title }

        // Groceries for this week: planned recipes' ingredients plus items added by hand.
        let weekStart = PlannerRules.weekStart(today, startsMonday: weekStartsMonday)
        let groceries = PlannerRules.groceryLines(kitchen: kitchen, recipes: recipeById, weekStart: weekStart)

        let doneTasks = visible.filter { PlannerRules.taskDone($0, on: today) }.count
        let doneHabits = dayHabits.filter { habitDone($0["id"] as? String ?? "") }.count

        self.init(
            dayKey: today, weekdayTitle: clock.weekdayTitle, dateTitle: clock.dateTitle, nowMinutes: clock.nowMinutes,
            weekStart: weekStart, tasks: taskRows, schedule: schedule, habits: habitRows, meals: mealRows.map { $0.2 },
            groceries: groceries, progressDone: doneTasks + doneHabits, progressTotal: visible.count + dayHabits.count
        )
    }
}

// MARK: - Rules ported from lib/aurea/date.ts and lib/aurea/kitchen.ts

enum PlannerRules {
    static let defaultSlotLabels = ["breakfast": "Breakfast", "lunch": "Lunch", "dinner": "Dinner", "snack": "Snack"]

    static func slotOrder(_ slot: String) -> Int {
        ["breakfast", "lunch", "dinner", "snack"].firstIndex(of: slot) ?? 4
    }

    static func isOverdue(_ task: JSONObject, today: String) -> Bool {
        guard (task["recurrence"] as? String ?? "none") == "none", let due = task["dueDate"] as? String, !due.isEmpty else { return false }
        return due < today && !taskDone(task, on: today)
    }

    static func taskOccurs(_ task: JSONObject, on day: String) -> Bool {
        if strings(task["excludedDates"]).contains(day) { return false }
        if let end = task["recurrenceEndDate"] as? String, !end.isEmpty, day > end { return false }
        guard let due = task["dueDate"] as? String, !due.isEmpty else { return false }
        if day < due { return false }
        let weekday = DayKey.weekday(day)
        switch task["recurrence"] as? String ?? "none" {
        case "daily": return true
        case "weekdays": return weekday >= 1 && weekday <= 5
        case "weekends": return weekday == 0 || weekday == 6
        case "weekly":
            let days = ints(task["recurrenceDays"])
            return (days.isEmpty ? [DayKey.weekday(due)] : days).contains(weekday)
        case "monthly": return DayKey.dayOfMonth(day) == DayKey.dayOfMonth(due)
        case "yearly": return DayKey.month(day) == DayKey.month(due) && DayKey.dayOfMonth(day) == DayKey.dayOfMonth(due)
        default: return due == day
        }
    }

    static func taskDone(_ task: JSONObject, on day: String) -> Bool {
        if (task["recurrence"] as? String ?? "none") != "none" {
            return strings(task["completedDates"]).contains(day)
        }
        return (task["status"] as? String) == "completed" || !((task["completedAt"] as? String) ?? "").isEmpty
    }

    static func habitOccurs(_ habit: JSONObject, on day: String) -> Bool {
        guard (habit["active"] as? Bool) == true else { return false }
        if strings(habit["excludedDates"]).contains(day) { return false }
        if let end = habit["recurrenceEndDate"] as? String, !end.isEmpty, day > end { return false }
        let weekday = DayKey.weekday(day)
        let weekdays = ints(habit["weekdays"])
        if !weekdays.isEmpty { return weekdays.contains(weekday) }
        switch habit["frequency"] as? String ?? "daily" {
        case "weekdays": return weekday >= 1 && weekday <= 5
        case "weekly", "custom": return false
        default: return true
        }
    }

    static func weekStart(_ day: String, startsMonday: Bool) -> String {
        let weekday = DayKey.weekday(day)
        let back = startsMonday ? (weekday + 6) % 7 : weekday
        return DayKey.add(day, -back)
    }

    /// Same key the web app files grocery check-offs under: lower case, single spaces, simple plural folded.
    static func groceryKey(_ name: String) -> String {
        let words = name.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
            .split(whereSeparator: { $0.isWhitespace }).joined(separator: " ")
        let chars = Array(words)
        let n = chars.count
        func lettersBefore(_ offset: Int) -> Bool {
            guard offset >= 3 else { return false }
            return chars[(offset - 3)..<offset].allSatisfy { $0 >= "a" && $0 <= "z" }
        }
        var offset = -1
        var ending = ""
        if words.hasSuffix("es"), lettersBefore(n - 2) { offset = n - 2; ending = "es" }
        else if words.hasSuffix("s"), lettersBefore(n - 1) { offset = n - 1; ending = "s" }
        guard offset >= 0 else { return words }
        let stem = String(chars[0..<offset])
        if chars[offset - 1] == "s" { return words }
        if ending == "es" {
            let keepE = !(stem.hasSuffix("o") || stem.hasSuffix("ch") || stem.hasSuffix("sh") || stem.hasSuffix("x"))
            return stem + (keepE ? "e" : "")
        }
        return stem
    }

    static func groceryLines(kitchen: JSONObject, recipes: [String: JSONObject], weekStart: String) -> [GroceryRow] {
        let weekEnd = DayKey.add(weekStart, 6)
        let checks = Set(strings((kitchen["groceryChecks"] as? JSONObject)?[weekStart]))
        let cleared = Set(strings((kitchen["groceryCleared"] as? JSONObject)?[weekStart]))
        var order: [String] = []
        var fromMeals: [String: (name: String, amounts: [String])] = [:]
        let meals = objects(kitchen["meals"])
            .filter { let date = $0["date"] as? String ?? ""; return date >= weekStart && date <= weekEnd }
            .sorted { ($0["date"] as? String ?? "") < ($1["date"] as? String ?? "") }
        for meal in meals {
            guard (meal["logged"] as? Bool) != true, let recipe = recipes[meal["recipeId"] as? String ?? ""] else { continue }
            for ingredient in objects(recipe["ingredients"]) {
                let name = (ingredient["name"] as? String ?? "").trimmingCharacters(in: .whitespaces)
                guard !name.isEmpty else { continue }
                let key = groceryKey(name)
                if fromMeals[key] == nil { order.append(key); fromMeals[key] = (name, []) }
                if let amount = ingredient["amount"] as? String, !amount.trimmingCharacters(in: .whitespaces).isEmpty {
                    fromMeals[key]?.amounts.append(amount)
                }
            }
        }
        var lines: [GroceryRow] = order.compactMap { key in
            guard !cleared.contains(key), let line = fromMeals[key] else { return nil }
            return GroceryRow(key: key, name: line.name, amount: line.amounts.count == 1 ? line.amounts[0] : nil, checked: checks.contains(key), manualId: nil)
        }
        for item in objects(kitchen["groceries"]) {
            guard let id = item["id"] as? String else { continue }
            lines.append(GroceryRow(key: "manual:\(id)", name: item["name"] as? String ?? "Item", amount: item["amount"] as? String,
                                    checked: (item["checked"] as? Bool) ?? false, manualId: id))
        }
        return lines.sorted { a, b in
            if a.checked != b.checked { return !a.checked }
            return a.name.localizedCaseInsensitiveCompare(b.name) == .orderedAscending
        }
    }
}

// MARK: - Dates and times

/// "Now" in the planner's time zone (Settings → Time zone, or the device's when it's "auto").
struct PlannerClock {
    let timeZone: TimeZone
    let now: Date
    private let calendar: Calendar

    init(settings: JSONObject?, now: Date = Date()) {
        let setting = settings?["timeZone"] as? String ?? "auto"
        timeZone = (setting == "auto" ? nil : TimeZone(identifier: setting)) ?? .current
        self.now = now
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = timeZone
        self.calendar = calendar
    }

    func dayKey(_ date: Date) -> String {
        let parts = calendar.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", parts.year ?? 0, parts.month ?? 0, parts.day ?? 0)
    }

    func minutes(_ date: Date) -> Int {
        let parts = calendar.dateComponents([.hour, .minute], from: date)
        return (parts.hour ?? 0) * 60 + (parts.minute ?? 0)
    }

    var todayKey: String { dayKey(now) }
    var nowMinutes: Int { minutes(now) }
    var weekdayTitle: String { format("EEEE") }
    var dateTitle: String { format("MMMM d") }

    private func format(_ template: String) -> String {
        let formatter = DateFormatter()
        formatter.timeZone = timeZone
        formatter.setLocalizedDateFormatFromTemplate(template)
        return formatter.string(from: now)
    }
}

/// Date keys ("2026-12-18") worked with at midday UTC, like parseDateKey in the web app.
enum DayKey {
    private static let utc: Calendar = {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "UTC")!
        return calendar
    }()

    static func date(_ key: String) -> Date? {
        let parts = key.split(separator: "-").compactMap { Int($0) }
        guard parts.count == 3 else { return nil }
        return utc.date(from: DateComponents(year: parts[0], month: parts[1], day: parts[2], hour: 12))
    }

    static func key(_ date: Date) -> String {
        let parts = utc.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", parts.year ?? 0, parts.month ?? 0, parts.day ?? 0)
    }

    static func add(_ key: String, _ days: Int) -> String {
        guard let start = date(key), let moved = utc.date(byAdding: .day, value: days, to: start) else { return key }
        return self.key(moved)
    }

    /// 0 = Sunday … 6 = Saturday, like Date.getDay().
    static func weekday(_ key: String) -> Int {
        guard let midday = date(key) else { return 0 }
        return utc.component(.weekday, from: midday) - 1
    }

    static func dayOfMonth(_ key: String) -> Int { date(key).map { utc.component(.day, from: $0) } ?? 0 }
    static func month(_ key: String) -> Int { date(key).map { utc.component(.month, from: $0) } ?? 0 }
}

enum PlannerFormat {
    private static let timeFormatter: DateFormatter = {
        let formatter = DateFormatter()
        formatter.timeZone = TimeZone(identifier: "UTC")
        formatter.dateStyle = .none
        formatter.timeStyle = .short
        return formatter
    }()

    /// 570 → "9:30 AM" (or "09:30" on a 24-hour device).
    static func time(_ minutes: Int) -> String {
        let date = Date(timeIntervalSince1970: TimeInterval(((minutes % 1440) + 1440) % 1440 * 60))
        return timeFormatter.string(from: date)
    }

    static func parseISO(_ text: String) -> Date? {
        let withFraction = ISO8601DateFormatter()
        withFraction.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        if let date = withFraction.date(from: text) { return date }
        let plain = ISO8601DateFormatter()
        plain.formatOptions = [.withInternetDateTime]
        return plain.date(from: text)
    }

    /// The format the web app uses for timestamps (Date.toISOString()).
    static func isoNow(_ date: Date = Date()) -> String {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        formatter.timeZone = TimeZone(identifier: "UTC")
        return formatter.string(from: date)
    }
}

// MARK: - JSON helpers

func objects(_ value: Any?) -> [JSONObject] { (value as? [Any])?.compactMap { $0 as? JSONObject } ?? [] }
func strings(_ value: Any?) -> [String] { (value as? [Any])?.compactMap { $0 as? String } ?? [] }
func ints(_ value: Any?) -> [Int] { (value as? [Any])?.compactMap { ($0 as? NSNumber)?.intValue } ?? [] }
func number(_ value: Any?) -> Double { (value as? NSNumber)?.doubleValue ?? 0 }

/// "HH:MM" → minutes after midnight.
func minutes(_ value: Any?) -> Int? {
    guard let text = value as? String, !text.isEmpty else { return nil }
    let parts = text.split(separator: ":").compactMap { Int($0) }
    guard let hours = parts.first else { return nil }
    return hours * 60 + (parts.count > 1 ? parts[1] : 0)
}

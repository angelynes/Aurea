import AppIntents
import SwiftUI
import WidgetKit

struct TodayWidgetView: View {
    let entry: AureaEntry
    @Environment(\.widgetFamily) private var family

    private var model: TodayModel { entry.model }
    private var big: Bool { family == .systemLarge || family == .systemExtraLarge }

    var body: some View {
        if let blocker = entry.blocker {
            BlockerView(message: blocker)
        } else {
            switch family {
            case .systemSmall: small
            case .systemMedium: medium
            case .systemExtraLarge where entry.section == .overview: extraLarge
            default: large
            }
        }
    }

    // MARK: Small

    @ViewBuilder private var small: some View {
        switch entry.section {
        case .overview:
            VStack(alignment: .leading, spacing: 6) {
                DateHeader(model: model, compact: true, offline: entry.offline)
                Spacer(minLength: 0)
                ProgressLine(model: model)
                if let item = model.current ?? model.next {
                    NextLine(row: item, isNow: item.id == model.current?.id)
                } else {
                    Text(model.tasksLeft == 0 ? "All clear ✦" : "\(model.tasksLeft) to do")
                        .font(AureaTheme.body(13)).foregroundStyle(AureaTheme.soft)
                }
            }
        default:
            VStack(alignment: .leading, spacing: 6) {
                SectionLabel(title: sectionTitle, count: sectionCount)
                sectionRows(limit: 3, compact: true)
                Spacer(minLength: 0)
            }
        }
    }

    // MARK: Medium

    @ViewBuilder private var medium: some View {
        switch entry.section {
        case .overview:
            HStack(alignment: .top, spacing: 14) {
                VStack(alignment: .leading, spacing: 8) {
                    DateHeader(model: model, compact: true, offline: entry.offline)
                    TaskList(tasks: model.tasks, day: model.dayKey, limit: 3, compact: true)
                    Spacer(minLength: 0)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                Rectangle().fill(AureaTheme.hairline).frame(width: 0.5)
                VStack(alignment: .leading, spacing: 8) {
                    SectionLabel(title: "Next", count: nil)
                    ScheduleList(model: model, limit: model.habits.isEmpty ? 3 : 1, compact: true)
                    Spacer(minLength: 0)
                    if !model.habits.isEmpty {
                        RoutineLine(habits: model.habits, day: model.dayKey)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
        case .kitchen:
            HStack(alignment: .top, spacing: 14) {
                VStack(alignment: .leading, spacing: 8) {
                    SectionLabel(title: "Menu", count: nil)
                    MealList(meals: model.meals, limit: 3)
                    Spacer(minLength: 0)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                Rectangle().fill(AureaTheme.hairline).frame(width: 0.5)
                VStack(alignment: .leading, spacing: 8) {
                    SectionLabel(title: "Groceries", count: model.groceriesLeft.count, addKind: "grocery")
                    GroceryList(rows: model.groceriesLeft, weekStart: model.weekStart, limit: 3)
                    Spacer(minLength: 0)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
        default:
            VStack(alignment: .leading, spacing: 8) {
                SectionLabel(title: sectionTitle, count: sectionCount, addKind: addKind)
                sectionRows(limit: entry.section == .habits ? 6 : 4, compact: true)
                Spacer(minLength: 0)
            }
        }
    }

    // MARK: Large

    @ViewBuilder private var large: some View {
        switch entry.section {
        case .overview:
            GeometryReader { proxy in
                LargeOverview(model: model, height: proxy.size.height, offline: entry.offline)
            }
        case .kitchen:
            VStack(alignment: .leading, spacing: 12) {
                DateHeader(model: model, compact: false, offline: entry.offline)
                VStack(alignment: .leading, spacing: 6) {
                    SectionLabel(title: "Menu", count: nil)
                    MealList(meals: model.meals, limit: 4)
                }
                VStack(alignment: .leading, spacing: 6) {
                    SectionLabel(title: "Groceries", count: model.groceriesLeft.count, addKind: "grocery")
                    GroceryList(rows: model.groceriesLeft, weekStart: model.weekStart, limit: big && family == .systemExtraLarge ? 10 : 6)
                }
                Spacer(minLength: 0)
            }
        default:
            VStack(alignment: .leading, spacing: 10) {
                DateHeader(model: model, compact: false, offline: entry.offline)
                SectionLabel(title: sectionTitle, count: sectionCount, addKind: addKind)
                sectionRows(limit: entry.section == .habits ? 12 : 8, compact: false)
                Spacer(minLength: 0)
            }
        }
    }

    // MARK: Extra large (iPad, Mac)

    private var extraLarge: some View {
        HStack(alignment: .top, spacing: 18) {
            VStack(alignment: .leading, spacing: 12) {
                DateHeader(model: model, compact: false, offline: entry.offline)
                ProgressLine(model: model)
                SectionLabel(title: "To do", count: model.tasksLeft, addKind: "task")
                TaskList(tasks: model.tasks, day: model.dayKey, limit: 7, compact: false)
                Spacer(minLength: 0)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            Rectangle().fill(AureaTheme.hairline).frame(width: 0.5)
            VStack(alignment: .leading, spacing: 12) {
                SectionLabel(title: "Schedule", count: nil)
                ScheduleList(model: model, limit: 4, compact: false)
                if !model.habits.isEmpty {
                    SectionLabel(title: "Routines", count: nil, countText: routinesCount)
                    HabitGrid(habits: model.habits, day: model.dayKey, limit: 6)
                }
                SectionLabel(title: "Menu", count: nil)
                MealList(meals: model.meals, limit: 3)
                Spacer(minLength: 0)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    private var routinesCount: String {
        "\(model.habits.filter(\.done).count)/\(model.habits.count)"
    }

    // MARK: One section

    private var sectionTitle: String {
        switch entry.section {
        case .overview, .tasks: return "To do"
        case .schedule: return "Schedule"
        case .habits: return "Routines"
        case .kitchen: return "Groceries"
        }
    }

    private var sectionCount: Int? {
        switch entry.section {
        case .overview, .tasks: return model.tasksLeft
        case .habits: return model.habits.filter { !$0.done }.count
        case .kitchen: return model.groceriesLeft.count
        case .schedule: return nil
        }
    }

    private var addKind: String? {
        switch entry.section {
        case .overview, .tasks: return "task"
        case .kitchen: return "grocery"
        default: return nil
        }
    }

    @ViewBuilder private func sectionRows(limit: Int, compact: Bool) -> some View {
        switch entry.section {
        case .overview, .tasks: TaskList(tasks: model.tasks, day: model.dayKey, limit: limit, compact: compact)
        case .schedule: ScheduleList(model: model, limit: limit, compact: compact)
        case .habits: HabitGrid(habits: model.habits, day: model.dayKey, limit: limit)
        case .kitchen: GroceryList(rows: model.groceriesLeft, weekStart: model.weekStart, limit: limit)
        }
    }
}

// MARK: - Pieces

struct DateHeader: View {
    let model: TodayModel
    let compact: Bool
    let offline: Bool

    var body: some View {
        HStack(alignment: .firstTextBaseline) {
            VStack(alignment: .leading, spacing: 0) {
                Text(model.weekdayTitle)
                    .font(AureaTheme.heading(compact ? 19 : 24))
                    .foregroundStyle(AureaTheme.primary)
                Text(model.dateTitle.uppercased())
                    .font(AureaTheme.label(9)).tracking(1.2)
                    .foregroundStyle(AureaTheme.muted)
            }
            Spacer(minLength: 4)
            if offline {
                Image(systemName: "icloud.slash").font(.system(size: 10)).foregroundStyle(AureaTheme.faint)
            }
        }
    }
}

struct SectionLabel: View {
    let title: String
    let count: Int?
    var addKind: String? = nil
    /// Shown in place of the count, e.g. "1/4".
    var countText: String? = nil

    var body: some View {
        HStack(spacing: 5) {
            Text(title.uppercased())
                .font(AureaTheme.label(9.5)).tracking(1.1)
                .foregroundStyle(AureaTheme.secondary)
            if let countText {
                Text(countText).font(AureaTheme.label(9.5)).foregroundStyle(AureaTheme.faint)
            } else if let count {
                Text("\(count)").font(AureaTheme.label(9.5)).foregroundStyle(AureaTheme.faint)
            }
            Spacer(minLength: 0)
            if let addKind, let url = URL(string: "aurea-widget://add?kind=\(addKind)") {
                Link(destination: url) {
                    Image(systemName: "plus")
                        .font(.system(size: 10, weight: .semibold))
                        .foregroundStyle(AureaTheme.primary)
                        .frame(width: 20, height: 20)
                        .background(Circle().fill(AureaTheme.sidebar))
                }
            }
        }
    }
}

struct TaskList: View {
    let tasks: [TaskRow]
    let day: String
    let limit: Int
    let compact: Bool

    var body: some View {
        if tasks.isEmpty {
            EmptyLine(text: "Nothing waiting. Breathing room ✦")
        } else {
            VStack(alignment: .leading, spacing: compact ? 5 : 7) {
                ForEach(tasks.prefix(limit)) { task in
                    TaskLine(task: task, day: day, compact: compact)
                }
                MoreLine(hidden: tasks.count - limit)
            }
        }
    }
}

struct ScheduleList: View {
    let model: TodayModel
    let limit: Int
    let compact: Bool

    var body: some View {
        let rows = Array(model.upcoming.prefix(limit))
        if rows.isEmpty {
            EmptyLine(text: model.schedule.isEmpty ? "Nothing scheduled" : "Done for today ✦")
        } else {
            VStack(alignment: .leading, spacing: compact ? 6 : 8) {
                ForEach(rows) { row in
                    ScheduleLine(row: row, isNow: row.id == model.current?.id, day: model.dayKey, compact: compact)
                }
            }
        }
    }
}

struct ScheduleLine: View {
    let row: ScheduleRow
    let isNow: Bool
    let day: String
    let compact: Bool

    var body: some View {
        HStack(alignment: .center, spacing: 7) {
            RoundedRectangle(cornerRadius: 1.5)
                .fill(isNow ? AureaTheme.accent : AureaTheme.swatch(row.colorHex))
                .frame(width: 3, height: compact ? 24 : 28)
            VStack(alignment: .leading, spacing: 1) {
                Text(isNow ? "Now · \(row.timeLabel)" : row.timeLabel)
                    .font(AureaTheme.label(9)).monospacedDigit()
                    .foregroundStyle(isNow ? AureaTheme.accent : AureaTheme.muted)
                Text(row.title)
                    .font(AureaTheme.body(compact ? 12.5 : 13.5))
                    .foregroundStyle(row.done ? AureaTheme.faint : AureaTheme.ink)
                    .strikethrough(row.done, color: AureaTheme.faint)
                    .lineLimit(1)
            }
            Spacer(minLength: 2)
            if let target = row.targetId, row.kind == .task {
                Button(intent: ToggleTaskIntent(taskId: target, day: day)) { CheckCircle(done: row.done, size: 14) }
                    .buttonStyle(.plain)
            } else if let target = row.targetId, row.kind == .habit {
                Button(intent: ToggleHabitIntent(habitId: target, day: day)) { CheckCircle(done: row.done, size: 14) }
                    .buttonStyle(.plain)
            }
        }
    }
}

struct NextLine: View {
    let row: ScheduleRow
    let isNow: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(isNow ? "NOW" : "NEXT · \(row.timeLabel)")
                .font(AureaTheme.label(8.5)).tracking(1)
                .foregroundStyle(isNow ? AureaTheme.accent : AureaTheme.muted)
            Text(row.title).font(AureaTheme.body(12.5)).foregroundStyle(AureaTheme.ink).lineLimit(2)
        }
    }
}

/// The large Today overview, top to bottom: Schedule, To do, Routines. Every row has a fixed
/// height and the widget measures the room it really has, so it works out exactly what fits:
/// - every schedule item that isn't over yet shows (only if a day has more than the whole widget
///   can hold does the list stop);
/// - to-dos get the room that's left, with "+ N more" for the rest;
/// - routines get what's left after that, or are left out when there's no room.
/// Done to-dos and routines drop out and the next open ones move up.
struct LargeOverview: View {
    let model: TodayModel
    let height: CGFloat
    let offline: Bool

    static let headerHeight: CGFloat = 42
    static let progressHeight: CGFloat = 20
    static let sectionGap: CGFloat = 10
    static let labelHeight: CGFloat = 22
    static let taskHeight: CGFloat = 22
    static let scheduleHeight: CGFloat = 33
    static let routineHeight: CGFloat = 22
    static let moreHeight: CGFloat = 16

    private var tasks: [TaskRow] { model.tasks.filter { !$0.done } }
    private var schedule: [ScheduleRow] { model.upcoming }
    private var openRoutines: [HabitRow] { model.habits.filter { !$0.done } }

    struct Fit {
        var schedule = 0
        var showTasks = false
        var tasks = 0
        var showRoutines = false
        var routineRows = 0
    }

    private var fit: Fit {
        var fit = Fit()
        let section = Self.sectionGap + Self.labelHeight
        var room = height - Self.headerHeight - Self.progressHeight

        // 1. Schedule: everything still to come.
        if !schedule.isEmpty {
            room -= section
            fit.schedule = min(schedule.count, max(1, Int(room / Self.scheduleHeight)))
            room -= CGFloat(fit.schedule) * Self.scheduleHeight
        }

        // 2. To do: as many as fit, then "+ N more".
        let t = tasks.count
        if room >= section + (t == 0 ? Self.taskHeight : Self.moreHeight) {
            fit.showTasks = true
            room -= section
            if t == 0 {
                room -= Self.taskHeight
            } else {
                for n in stride(from: t, through: 0, by: -1) {
                    let need = CGFloat(n) * Self.taskHeight + (n < t ? Self.moreHeight : 0)
                    if need <= room { fit.tasks = n; room -= need; break }
                }
            }
        }

        // 3. Routines: only if at least one row (and its "+ more") fits.
        if !model.habits.isEmpty {
            let r = openRoutines.count
            let allRows = (r + 1) / 2
            if r == 0 {
                if room >= section + Self.routineHeight { fit.showRoutines = true }
            } else {
                for n in stride(from: allRows, through: 1, by: -1) {
                    let need = section + CGFloat(n) * Self.routineHeight + (n * 2 < r ? Self.moreHeight : 0)
                    if need <= room { fit.showRoutines = true; fit.routineRows = n; break }
                }
            }
        }
        return fit
    }

    var body: some View {
        let fit = self.fit
        let shownRoutines = Array(openRoutines.prefix(fit.routineRows * 2))
        let pairs = stride(from: 0, to: shownRoutines.count, by: 2).map { Array(shownRoutines[$0..<min($0 + 2, shownRoutines.count)]) }
        VStack(alignment: .leading, spacing: 0) {
            DateHeader(model: model, compact: false, offline: offline)
                .frame(height: Self.headerHeight, alignment: .topLeading)
            ProgressLine(model: model)
                .frame(height: Self.progressHeight, alignment: .center)

            if !schedule.isEmpty {
                header { SectionLabel(title: "Schedule", count: nil) }
                ForEach(schedule.prefix(fit.schedule)) { row in
                    ScheduleLine(row: row, isNow: row.id == model.current?.id, day: model.dayKey, compact: false)
                        .frame(height: Self.scheduleHeight)
                }
            }

            if fit.showTasks {
                header { SectionLabel(title: "To do", count: tasks.count, addKind: "task") }
                if tasks.isEmpty {
                    EmptyLine(text: "Nothing waiting. Breathing room ✦").frame(height: Self.taskHeight, alignment: .leading)
                }
                ForEach(tasks.prefix(fit.tasks)) { task in
                    TaskLine(task: task, day: model.dayKey, compact: false).frame(height: Self.taskHeight)
                }
                if fit.tasks < tasks.count {
                    MoreLine(hidden: tasks.count - fit.tasks).frame(height: Self.moreHeight, alignment: .leading)
                }
            }

            if fit.showRoutines {
                header {
                    SectionLabel(title: "Routines", count: nil,
                                 countText: "\(model.habits.count - openRoutines.count)/\(model.habits.count)")
                }
                if openRoutines.isEmpty {
                    EmptyLine(text: "All done ✦").frame(height: Self.routineHeight, alignment: .leading)
                }
                ForEach(pairs.indices, id: \.self) { index in
                    HStack(spacing: 8) {
                        ForEach(pairs[index]) { habit in RoutineCell(habit: habit, day: model.dayKey) }
                        if pairs[index].count == 1 { Spacer().frame(maxWidth: .infinity) }
                    }
                    .frame(height: Self.routineHeight)
                }
                if shownRoutines.count < openRoutines.count {
                    MoreLine(hidden: openRoutines.count - shownRoutines.count).frame(height: Self.moreHeight, alignment: .leading)
                }
            }
            Spacer(minLength: 0)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }

    private func header<Content: View>(@ViewBuilder _ content: () -> Content) -> some View {
        content()
            .frame(height: Self.labelHeight, alignment: .center)
            .padding(.top, Self.sectionGap)
    }
}

/// One to-do with its check circle.
struct TaskLine: View {
    let task: TaskRow
    let day: String
    let compact: Bool

    var body: some View {
        HStack(spacing: 7) {
            Button(intent: ToggleTaskIntent(taskId: task.id, day: day)) {
                CheckCircle(done: task.done, tint: task.colorHex)
            }
            .buttonStyle(.plain)
            Text(task.title)
                .font(AureaTheme.body(compact ? 12.5 : 13.5))
                .foregroundStyle(AureaTheme.ink)
                .lineLimit(1)
            Spacer(minLength: 2)
            if task.overdue {
                Text("Overdue").font(AureaTheme.label(8.5)).foregroundStyle(AureaTheme.danger)
            }
        }
    }
}

/// One routine with its check circle, half the width.
struct RoutineCell: View {
    let habit: HabitRow
    let day: String

    var body: some View {
        Button(intent: ToggleHabitIntent(habitId: habit.id, day: day)) {
            HStack(spacing: 6) {
                CheckCircle(done: habit.done, size: 14, tint: habit.colorHex)
                Text(habit.name)
                    .font(AureaTheme.body(12.5))
                    .foregroundStyle(habit.done ? AureaTheme.faint : AureaTheme.ink)
                    .lineLimit(1)
                Spacer(minLength: 0)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .buttonStyle(.plain)
    }
}

/// Medium overview: how many routines are done, and a check circle for the next one.
struct RoutineLine: View {
    let habits: [HabitRow]
    let day: String

    var body: some View {
        VStack(alignment: .leading, spacing: 5) {
            Rectangle().fill(AureaTheme.hairline).frame(height: 0.5)
            HStack(spacing: 5) {
                SectionLabel(title: "Routines", count: nil, countText: "\(habits.filter(\.done).count)/\(habits.count)")
                HStack(spacing: 3) {
                    ForEach(habits.prefix(8)) { habit in
                        Circle()
                            .fill(habit.done ? AureaTheme.swatch(habit.colorHex) : AureaTheme.hairline)
                            .frame(width: 6, height: 6)
                    }
                }
            }
            if let next = habits.first(where: { !$0.done }) {
                Button(intent: ToggleHabitIntent(habitId: next.id, day: day)) {
                    HStack(spacing: 7) {
                        CheckCircle(done: false, size: 14, tint: next.colorHex)
                        Text(next.name).font(AureaTheme.body(12.5)).foregroundStyle(AureaTheme.ink).lineLimit(1)
                        Spacer(minLength: 0)
                    }
                }
                .buttonStyle(.plain)
            } else {
                Text("All done ✦").font(AureaTheme.body(12)).italic().foregroundStyle(AureaTheme.muted)
            }
        }
    }
}

struct HabitGrid: View {
    let habits: [HabitRow]
    let day: String
    let limit: Int

    var body: some View {
        if habits.isEmpty {
            EmptyLine(text: "No routines today")
        } else {
            let shown = Array((habits.filter { !$0.done } + habits.filter(\.done)).prefix(limit))
            let rows = stride(from: 0, to: shown.count, by: 2).map { Array(shown[$0..<min($0 + 2, shown.count)]) }
            VStack(alignment: .leading, spacing: 6) {
                ForEach(rows.indices, id: \.self) { index in
                    HStack(spacing: 8) {
                        ForEach(rows[index]) { habit in cell(habit) }
                        if rows[index].count == 1 { Spacer().frame(maxWidth: .infinity) }
                    }
                }
            }
        }
    }

    private func cell(_ habit: HabitRow) -> some View {
        RoutineCell(habit: habit, day: day)
    }
}

struct MealList: View {
    let meals: [MealRow]
    let limit: Int

    var body: some View {
        if meals.isEmpty {
            EmptyLine(text: "No meals planned")
        } else {
            VStack(alignment: .leading, spacing: 6) {
                ForEach(meals.prefix(limit)) { meal in
                    VStack(alignment: .leading, spacing: 1) {
                        Text([meal.slotLabel, meal.timeLabel].compactMap { $0 }.joined(separator: " · ").uppercased())
                            .font(AureaTheme.label(8.5)).tracking(0.8)
                            .foregroundStyle(AureaTheme.muted)
                        Text(meal.title).font(AureaTheme.heading(13.5)).foregroundStyle(AureaTheme.ink).lineLimit(1)
                    }
                }
            }
        }
    }
}

struct MenuLine: View {
    let meals: [MealRow]

    var body: some View {
        HStack(spacing: 6) {
            Image(systemName: "fork.knife").font(.system(size: 10)).foregroundStyle(AureaTheme.accent)
            Text(meals.prefix(3).map { "\($0.slotLabel): \($0.title)" }.joined(separator: "  ·  "))
                .font(AureaTheme.body(11.5)).foregroundStyle(AureaTheme.soft).lineLimit(1)
        }
    }
}

struct GroceryList: View {
    let rows: [GroceryRow]
    let weekStart: String
    let limit: Int

    var body: some View {
        if rows.isEmpty {
            EmptyLine(text: "List is clear ✦")
        } else {
            VStack(alignment: .leading, spacing: 5) {
                ForEach(rows.prefix(limit)) { row in
                    Button(intent: ToggleGroceryIntent(row: row, weekStart: weekStart)) {
                        HStack(spacing: 7) {
                            CheckCircle(done: row.checked, size: 14)
                            Text(row.name).font(AureaTheme.body(12.5)).foregroundStyle(AureaTheme.ink).lineLimit(1)
                            if let amount = row.amount, !amount.isEmpty {
                                Text(amount).font(AureaTheme.body(11)).foregroundStyle(AureaTheme.faint).lineLimit(1)
                            }
                            Spacer(minLength: 0)
                        }
                    }
                    .buttonStyle(.plain)
                }
                MoreLine(hidden: rows.count - limit)
            }
        }
    }
}

struct MoreLine: View {
    let hidden: Int
    var body: some View {
        if hidden > 0 {
            Text("+ \(hidden) more").font(AureaTheme.body(10.5)).foregroundStyle(AureaTheme.faint)
        }
    }
}

struct EmptyLine: View {
    let text: String
    var body: some View {
        Text(text).font(AureaTheme.body(12)).italic().foregroundStyle(AureaTheme.muted)
    }
}

struct BlockerView: View {
    let message: String
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("Aurea").font(AureaTheme.heading(20)).foregroundStyle(AureaTheme.primary)
            Text(message).font(AureaTheme.body(12)).foregroundStyle(AureaTheme.soft)
            Spacer(minLength: 0)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

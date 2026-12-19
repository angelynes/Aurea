import Foundation
#if canImport(WidgetKit)
import WidgetKit
#endif

/// Something the app or a widget changes in the planner. Each one becomes a few small
/// patches, saved only if nobody else saved in between (otherwise it reads and tries again).
enum PlannerAction {
    case toggleTask(id: String, day: String)
    case toggleHabit(id: String, day: String)
    case toggleGrocery(key: String, manualId: String?, weekStart: String)
    case addTask(title: String, day: String)
    case addGrocery(name: String)

    /// Patches for supabase/widget.sql's aurea_widget_patch, worked out from a fresh snapshot.
    /// Mirrors toggleTask / toggleHabit / the grocery list in the web app.
    func patches(in snapshot: JSONObject, now: Date = Date()) -> [JSONObject] {
        let stamp = PlannerFormat.isoNow(now)
        switch self {
        case let .toggleTask(id, day):
            let tasks = objects(snapshot["tasks"])
            guard let index = tasks.firstIndex(where: { ($0["id"] as? String) == id }) else { return [] }
            var task = tasks[index]
            let subtaskIds = objects(task["subtasks"]).compactMap { $0["id"] as? String }
            task["updatedAt"] = stamp
            if (task["recurrence"] as? String ?? "none") != "none" {
                var dates = strings(task["completedDates"])
                let complete = !dates.contains(day)
                if complete { dates.append(day) } else { dates.removeAll { $0 == day } }
                task["completedDates"] = dates
                return [
                    set(["tasks", String(index)], task),
                    set(["taskSubtaskCompletions", id, day], complete ? subtaskIds : []),
                ]
            }
            let complete = !PlannerRules.taskDone(task, on: day)
            task["status"] = complete ? "completed" : "todo"
            if complete { task["completedAt"] = stamp } else { task.removeValue(forKey: "completedAt") }
            return [
                set(["tasks", String(index)], task),
                set(["taskSubtaskCompletions", id, "__task"], complete ? subtaskIds : []),
            ]

        case let .toggleHabit(id, day):
            guard let habit = objects(snapshot["habits"]).first(where: { ($0["id"] as? String) == id }) else { return [] }
            let completions = snapshot["habitCompletions"] as? JSONObject ?? [:]
            var dates = strings(completions[id])
            let wasComplete = dates.contains(day)
            if wasComplete { dates.removeAll { $0 == day } } else { dates.append(day) }
            let subtaskIds = objects(habit["subtasks"]).compactMap { $0["id"] as? String }
            return [
                set(["habitCompletions", id], dates),
                set(["habitSubtaskCompletions", id, day], wasComplete ? [] : subtaskIds),
            ]

        case let .toggleGrocery(key, manualId, weekStart):
            let kitchen = snapshot["kitchen"] as? JSONObject ?? [:]
            if let manualId {
                let groceries = objects(kitchen["groceries"])
                guard let index = groceries.firstIndex(where: { ($0["id"] as? String) == manualId }) else { return [] }
                var item = groceries[index]
                item["checked"] = !((item["checked"] as? Bool) ?? false)
                return [set(["kitchen", "groceries", String(index)], item)]
            }
            var checks = strings((kitchen["groceryChecks"] as? JSONObject)?[weekStart])
            if checks.contains(key) { checks.removeAll { $0 == key } } else { checks.append(key) }
            return [set(["kitchen", "groceryChecks", weekStart], checks)]

        case let .addTask(title, day):
            let clean = title.trimmingCharacters(in: .whitespacesAndNewlines)
            guard !clean.isEmpty else { return [] }
            let maxOrder = objects(snapshot["tasks"]).map { ($0["order"] as? NSNumber)?.intValue ?? -1 }.max() ?? -1
            let task: JSONObject = [
                "id": UUID().uuidString.lowercased(),
                "title": clean,
                "status": "todo",
                "dueDate": day,
                "recurrence": "none",
                "order": maxOrder + 1,
                "createdAt": stamp,
                "updatedAt": stamp,
            ]
            return [append(["tasks"], task)]

        case let .addGrocery(name):
            let clean = name.trimmingCharacters(in: .whitespacesAndNewlines)
            guard !clean.isEmpty else { return [] }
            let item: JSONObject = ["id": UUID().uuidString.lowercased(), "name": clean, "checked": false, "createdAt": stamp]
            return [append(["kitchen", "groceries"], item)]
        }
    }

    private func set(_ path: [String], _ value: Any) -> JSONObject { ["op": "set", "path": path, "value": value] }
    private func append(_ path: [String], _ value: Any) -> JSONObject { ["op": "append", "path": path, "value": value] }
}

/// Reads and saves the planner for the app and the widgets, keeping a copy for offline use.
enum AureaStore {
    /// Fresh planner from the cloud (also cached for the widgets).
    static func refresh() async throws -> JSONObject {
        guard let snapshot = try await AureaClient.shared.fetchSnapshot() else { throw AureaError.noPlanner }
        SnapshotCache.save(snapshot)
        return snapshot
    }

    /// The cloud copy, or the last cached one when offline.
    static func latest() async -> (snapshot: JSONObject?, error: Error?) {
        do { return (try await refresh(), nil) }
        catch { return (SnapshotCache.load(), error) }
    }

    static func perform(_ action: PlannerAction) async throws {
        for _ in 0..<3 {
            let snapshot = try await refresh()
            let version = (snapshot["version"] as? NSNumber)?.intValue ?? 0
            let patches = action.patches(in: snapshot)
            if patches.isEmpty { return }
            if try await AureaClient.shared.patch(patches, expectedVersion: version) != nil {
                _ = try? await refresh()
                reloadWidgets()
                return
            }
        }
        throw AureaError.busy
    }

    static func reloadWidgets() {
        #if canImport(WidgetKit)
        WidgetCenter.shared.reloadAllTimelines()
        #endif
    }
}

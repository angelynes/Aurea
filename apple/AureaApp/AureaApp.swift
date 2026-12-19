import SwiftUI

@main
struct AureaWidgetsApp: App {
    @StateObject private var model = AppModel()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(model)
                .tint(AureaTheme.primary)
                .onOpenURL { url in model.open(url) }
        }
        #if os(macOS)
        .defaultSize(width: 420, height: 640)
        #endif
    }
}

@MainActor
final class AppModel: ObservableObject {
    enum Phase { case signedOut, loading, ready }

    @Published var phase: Phase
    @Published var today: TodayModel?
    @Published var message: String?
    @Published var busy = false
    @Published var addKind: AddKind?

    init() {
        phase = AureaClient.shared.isSignedIn ? .loading : .signedOut
        if let cached = SnapshotCache.load() { today = TodayModel(snapshot: cached) }
    }

    var email: String? { SessionStore.load()?.email }

    // MARK: Sign-in

    func sendCode(to email: String) async -> Bool {
        await run {
            try await AureaClient.shared.sendCode(to: email.trimmingCharacters(in: .whitespaces))
            self.message = "Check your email for a 6-digit code."
        }
    }

    func verify(email: String, code: String) async {
        let ok = await run {
            try await AureaClient.shared.verify(email: email.trimmingCharacters(in: .whitespaces), code: code.trimmingCharacters(in: .whitespaces))
        }
        if ok {
            message = nil
            phase = .loading
            await reload()
        }
    }

    func signOut() {
        AureaClient.shared.signOut()
        today = nil
        phase = .signedOut
        AureaStore.reloadWidgets()
    }

    // MARK: Planner

    func reload() async {
        guard AureaClient.shared.isSignedIn else { phase = .signedOut; return }
        do {
            let snapshot = try await AureaStore.refresh()
            today = TodayModel(snapshot: snapshot)
            message = nil
            phase = .ready
            AureaStore.reloadWidgets()
        } catch AureaError.signedOut {
            phase = .signedOut
        } catch {
            message = error.localizedDescription
            phase = today == nil ? .loading : .ready
        }
    }

    func perform(_ action: PlannerAction) async {
        let ok = await run { try await AureaStore.perform(action) }
        if ok, let snapshot = SnapshotCache.load() { today = TodayModel(snapshot: snapshot) }
    }

    func add(_ text: String, kind: AddKind) async {
        let day = PlannerClock(settings: SnapshotCache.load()?["settings"] as? JSONObject).todayKey
        await perform(kind == .task ? .addTask(title: text, day: day) : .addGrocery(name: text))
    }

    /// Links from the widgets: aurea-widget://add?kind=task|grocery, aurea-widget://today
    func open(_ url: URL) {
        guard url.scheme == "aurea-widget" else { return }
        if url.host == "add" {
            let kind = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems?.first(where: { $0.name == "kind" })?.value
            addKind = kind == "grocery" ? .grocery : .task
        }
        Task { await reload() }
    }

    @discardableResult
    private func run(_ work: () async throws -> Void) async -> Bool {
        busy = true
        defer { busy = false }
        do {
            try await work()
            return true
        } catch AureaError.signedOut {
            phase = .signedOut
            return false
        } catch {
            message = error.localizedDescription
            return false
        }
    }
}

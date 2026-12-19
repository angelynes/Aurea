import Foundation

typealias JSONObject = [String: Any]

enum AureaError: LocalizedError {
    case notConfigured
    case signedOut
    case noPlanner
    case busy
    case server(String)

    var errorDescription: String? {
        switch self {
        case .notConfigured: return "Add your Supabase publishable key in AureaConfig.swift."
        case .signedOut: return "Open Aurea Widgets and sign in."
        case .noPlanner: return "This account has no planner yet. Sign in on the web app first."
        case .busy: return "Another device was saving. Try again."
        case .server(let message): return message
        }
    }
}

/// The signed-in account, kept in the App Group so the widgets can use it too.
struct AureaSession: Codable {
    var accessToken: String
    var refreshToken: String
    var expiresAt: Date
    var userId: String
    var email: String?
}

enum SessionStore {
    private static let key = "aurea.session"
    static var defaults: UserDefaults { UserDefaults(suiteName: AureaConfig.appGroup) ?? .standard }

    static func load() -> AureaSession? {
        guard let data = defaults.data(forKey: key) else { return nil }
        return try? JSONDecoder().decode(AureaSession.self, from: data)
    }

    static func save(_ session: AureaSession) {
        if let data = try? JSONEncoder().encode(session) { defaults.set(data, forKey: key) }
    }

    static func clear() { defaults.removeObject(forKey: key) }
}

/// Talks to Aurea's Supabase project over plain HTTPS: email-code sign-in, the trimmed
/// widget snapshot, and small version-checked saves (see supabase/widget.sql).
final class AureaClient {
    static let shared = AureaClient()

    private let session: URLSession = {
        let configuration = URLSessionConfiguration.ephemeral
        configuration.timeoutIntervalForRequest = 15
        return URLSession(configuration: configuration)
    }()

    // MARK: Sign-in

    /// Emails a sign-in code (the same email the web app sends).
    func sendCode(to email: String) async throws {
        _ = try await send("auth/v1/otp", body: ["email": email, "create_user": false], bearer: nil)
    }

    /// Exchanges the emailed code for a session and remembers it.
    func verify(email: String, code: String) async throws {
        let data = try await send("auth/v1/verify", body: ["type": "email", "email": email, "token": code], bearer: nil)
        try storeSession(from: data, email: email)
    }

    func signOut() {
        SessionStore.clear()
        SnapshotCache.clear()
    }

    var isSignedIn: Bool { SessionStore.load() != nil }

    /// A session whose access token is good for at least another minute, refreshing it if needed.
    func validSession() async throws -> AureaSession {
        guard AureaConfig.isConfigured else { throw AureaError.notConfigured }
        guard let current = SessionStore.load() else { throw AureaError.signedOut }
        if current.expiresAt.timeIntervalSinceNow > 60 { return current }
        do {
            let data = try await send("auth/v1/token?grant_type=refresh_token", body: ["refresh_token": current.refreshToken], bearer: nil)
            return try storeSession(from: data, email: current.email)
        } catch {
            // The app and a widget may have refreshed at the same moment; use the newer one if so.
            if let latest = SessionStore.load(), latest.refreshToken != current.refreshToken, latest.expiresAt.timeIntervalSinceNow > 60 {
                return latest
            }
            if let aureaError = error as? AureaError, case .server(let message) = aureaError, message.lowercased().contains("token") {
                SessionStore.clear()
                throw AureaError.signedOut
            }
            throw error
        }
    }

    @discardableResult
    private func storeSession(from data: Data, email: String?) throws -> AureaSession {
        guard let json = try JSONSerialization.jsonObject(with: data) as? JSONObject,
              let access = json["access_token"] as? String,
              let refresh = json["refresh_token"] as? String else {
            throw AureaError.server("Sign-in didn't return a session.")
        }
        let expiresIn = (json["expires_in"] as? NSNumber)?.doubleValue ?? 3600
        let user = json["user"] as? JSONObject
        let session = AureaSession(
            accessToken: access,
            refreshToken: refresh,
            expiresAt: Date().addingTimeInterval(expiresIn),
            userId: user?["id"] as? String ?? "",
            email: (user?["email"] as? String) ?? email
        )
        SessionStore.save(session)
        return session
    }

    // MARK: Planner

    /// The trimmed planner (tasks, habits, nearby meals and events…), or nil if the account has none.
    func fetchSnapshot() async throws -> JSONObject? {
        let auth = try await validSession()
        let data = try await send("rest/v1/rpc/aurea_widget_snapshot", body: [String: Any](), bearer: auth.accessToken)
        let value = try JSONSerialization.jsonObject(with: data, options: [.fragmentsAllowed])
        return value as? JSONObject
    }

    /// Saves the patches if the planner is still at `expectedVersion`. Returns the new version,
    /// or nil when another device saved first.
    func patch(_ patches: [JSONObject], expectedVersion: Int) async throws -> Int? {
        let auth = try await validSession()
        let data = try await send("rest/v1/rpc/aurea_widget_patch", body: ["patches": patches, "expected_version": expectedVersion], bearer: auth.accessToken)
        let value = try JSONSerialization.jsonObject(with: data, options: [.fragmentsAllowed])
        return (value as? NSNumber)?.intValue
    }

    // MARK: HTTP

    private func send(_ path: String, body: Any, bearer: String?) async throws -> Data {
        guard AureaConfig.isConfigured else { throw AureaError.notConfigured }
        guard let url = URL(string: path, relativeTo: AureaConfig.supabaseURL) else { throw AureaError.server("Bad address.") }
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue(AureaConfig.publishableKey, forHTTPHeaderField: "apikey")
        if let bearer { request.setValue("Bearer \(bearer)", forHTTPHeaderField: "Authorization") }
        request.httpBody = try JSONSerialization.data(withJSONObject: body)

        let (data, response) = try await session.data(for: request)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        guard (200..<300).contains(status) else {
            if status == 401 && bearer != nil {
                SessionStore.clear()
                throw AureaError.signedOut
            }
            throw AureaError.server(Self.message(from: data) ?? "Aurea's server said \(status).")
        }
        return data
    }

    private static func message(from data: Data) -> String? {
        guard let json = try? JSONSerialization.jsonObject(with: data) as? JSONObject else { return nil }
        for key in ["msg", "message", "error_description", "error"] {
            if let text = json[key] as? String, !text.isEmpty {
                if text.contains("aurea_widget_") { return "Run supabase/widget.sql in the Supabase SQL Editor first." }
                return text
            }
        }
        return nil
    }
}

/// The last planner the app or a widget fetched, so widgets still show something offline.
enum SnapshotCache {
    private static var fileURL: URL? {
        FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: AureaConfig.appGroup)?
            .appendingPathComponent("snapshot.json")
    }

    static func load() -> JSONObject? {
        guard let url = fileURL, let data = try? Data(contentsOf: url) else { return nil }
        return (try? JSONSerialization.jsonObject(with: data)) as? JSONObject
    }

    static func save(_ snapshot: JSONObject) {
        guard let url = fileURL, let data = try? JSONSerialization.data(withJSONObject: snapshot) else { return }
        try? data.write(to: url, options: .atomic)
    }

    static func clear() {
        guard let url = fileURL else { return }
        try? FileManager.default.removeItem(at: url)
    }
}

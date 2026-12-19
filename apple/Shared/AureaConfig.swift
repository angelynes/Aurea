import Foundation

/// The two values to fill in before the first build. Both are public (the web app ships
/// them to every browser too), so it's fine for them to live in the code.
enum AureaConfig {
    /// Supabase → Project Settings → API → Project URL.
    static let supabaseURL = URL(string: "https://oyxcgeqswpigdvlnvsvw.supabase.co")!

    /// Supabase → Project Settings → API Keys → Publishable key (starts with `sb_publishable_`).
    /// It's the same value as NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in Vercel.
    static let publishableKey = "sb_publishable_n9adnE0YPCAEIzTVcUoNXw__Ux3Cyfl"

    /// Shared storage between the app and its widgets. Must match the App Group in
    /// Signing & Capabilities for BOTH targets (see README).
    static let appGroup: String = {
        // SideStore/AltStore re-sign the app with your team and rename the group
        // (group.com.angelynes.aurea.TEAMID). They list the new name under ALTAppGroups.
        // The widget extension may not carry the list itself, so also check the app around it.
        var candidates: [String] = []
        for bundle in [Bundle.main, containingAppBundle].compactMap({ $0 }) {
            if let groups = bundle.object(forInfoDictionaryKey: "ALTAppGroups") as? [String] {
                candidates += groups.filter { $0.hasPrefix(defaultAppGroup) } + groups
            }
        }
        candidates.append(defaultAppGroup)
        // Use the first name this install is actually allowed to open.
        for group in candidates where FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group) != nil {
            return group
        }
        return candidates.first ?? defaultAppGroup
    }()
    static let defaultAppGroup = "group.com.angelynes.aurea"

    /// From inside the widget extension (…/AureaApp.app/PlugIns/X.appex), the app that contains it.
    private static var containingAppBundle: Bundle? {
        let url = Bundle.main.bundleURL
        guard url.pathExtension == "appex" else { return nil }
        return Bundle(url: url.deletingLastPathComponent().deletingLastPathComponent())
    }

    /// The web app, opened from the app's menu.
    static let webURL = URL(string: "https://my-aurea-planner.vercel.app/today")!

    static var isConfigured: Bool { !publishableKey.hasPrefix("PASTE_") }
}

import SwiftUI
#if canImport(UIKit)
import UIKit
#elseif canImport(AppKit)
import AppKit
#endif

/// Aurea's palette (app/globals.css), light and dark.
enum AureaTheme {
    static let background = Color(light: 0xFBF8F3, dark: 0x17151C)
    static let card = Color(light: 0xFFFDF9, dark: 0x201D27)
    static let sidebar = Color(light: 0xF2EDE3, dark: 0x1D1A23)
    static let ink = Color(light: 0x2F2A3D, dark: 0xECE6DC)
    static let primary = Color(light: 0x3B3550, dark: 0xE7E0F2)
    static let secondary = Color(light: 0x6B6380, dark: 0xB9B0C9)
    static let accent = Color(light: 0xD9A441, dark: 0xD9A441)
    static let soft = Color(light: 0x5E5770, dark: 0xCBC3D5)
    static let muted = Color(light: 0x8A8394, dark: 0x9B93A8)
    static let faint = Color(light: 0xA39A8C, dark: 0x7F778B)
    static let hairline = Color(light: 0xE7DFD0, dark: 0x3A3445)
    static let danger = Color(light: 0x9B5258, dark: 0xE4939A)

    static func heading(_ size: CGFloat) -> Font { .system(size: size, weight: .regular, design: .serif) }
    static func body(_ size: CGFloat, weight: Font.Weight = .regular) -> Font { .system(size: size, weight: weight) }
    static func label(_ size: CGFloat) -> Font { .system(size: size, weight: .semibold) }

    /// A category, routine or event colour from the planner ("#CADBE6"), or a soft default.
    static func swatch(_ hex: String?) -> Color {
        guard let hex, let value = UInt32(hex.trimmingCharacters(in: CharacterSet(charactersIn: "#")), radix: 16) else {
            return Color(light: 0xE9D7AE, dark: 0x6E5A32)
        }
        return Color(rgb: value)
    }
}

extension Color {
    init(rgb: UInt32) {
        self.init(.sRGB,
                  red: Double((rgb >> 16) & 0xFF) / 255,
                  green: Double((rgb >> 8) & 0xFF) / 255,
                  blue: Double(rgb & 0xFF) / 255,
                  opacity: 1)
    }

    init(light: UInt32, dark: UInt32) {
        #if canImport(UIKit)
        self.init(uiColor: UIColor { traits in
            UIColor(Color(rgb: traits.userInterfaceStyle == .dark ? dark : light))
        })
        #elseif canImport(AppKit)
        self.init(nsColor: NSColor(name: nil) { appearance in
            let isDark = appearance.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua
            return NSColor(Color(rgb: isDark ? dark : light))
        })
        #else
        self.init(rgb: light)
        #endif
    }
}

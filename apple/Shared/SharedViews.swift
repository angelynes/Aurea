import SwiftUI

/// Small pieces used by both the app and the widgets.

struct ProgressLine: View {
    let model: TodayModel

    var body: some View {
        HStack(spacing: 8) {
            GeometryReader { proxy in
                ZStack(alignment: .leading) {
                    Capsule().fill(AureaTheme.hairline)
                    Capsule().fill(AureaTheme.accent).frame(width: max(4, proxy.size.width * model.progress))
                }
            }
            .frame(height: 4)
            Text("\(model.progressDone)/\(model.progressTotal)")
                .font(AureaTheme.label(10)).monospacedDigit()
                .foregroundStyle(AureaTheme.muted)
        }
    }
}

struct CheckCircle: View {
    let done: Bool
    var size: CGFloat = 15
    /// A category or routine colour ("#CFE0CC"): the open circle is drawn in it.
    var tint: String? = nil

    private var ring: Color {
        if done { return AureaTheme.accent }
        if let tint { return AureaTheme.swatch(tint) }
        return AureaTheme.muted.opacity(0.7)
    }

    var body: some View {
        ZStack {
            Circle().strokeBorder(ring, lineWidth: tint == nil ? 1.2 : 2)
            if done {
                Circle().fill(AureaTheme.accent)
                Image(systemName: "checkmark").font(.system(size: size * 0.5, weight: .bold)).foregroundStyle(AureaTheme.card)
            }
        }
        .frame(width: size, height: size)
    }
}

import SwiftUI

struct RootView: View {
    @EnvironmentObject private var model: AppModel

    var body: some View {
        ZStack {
            AureaTheme.background.ignoresSafeArea()
            if !AureaConfig.isConfigured {
                SetupNeededView()
            } else {
                switch model.phase {
                case .signedOut: SignInView()
                case .loading where model.today == nil: ProgressView().task { await model.reload() }
                default: TodayScreen()
                }
            }
        }
        .foregroundStyle(AureaTheme.ink)
    }
}

struct SetupNeededView: View {
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Almost there").font(AureaTheme.heading(28)).foregroundStyle(AureaTheme.primary)
            Text("Paste your Supabase publishable key into AureaConfig.swift (in the Shared folder), then build again.")
                .font(AureaTheme.body(15)).foregroundStyle(AureaTheme.soft)
        }
        .padding(28)
    }
}

// MARK: - Sign in

struct SignInView: View {
    @EnvironmentObject private var model: AppModel
    @State private var email = ""
    @State private var code = ""
    @State private var codeSent = false

    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            Spacer()
            Text("Aurea").font(AureaTheme.heading(40)).foregroundStyle(AureaTheme.primary)
            Text("Sign in with the email you use for Aurea. Your widgets will show the same planner.")
                .font(AureaTheme.body(15)).foregroundStyle(AureaTheme.soft)

            VStack(alignment: .leading, spacing: 10) {
                field("Email", text: $email, isEmail: true)
                    .disabled(codeSent)
                if codeSent {
                    field("6-digit code", text: $code, isEmail: false)
                }
            }

            Button {
                Task {
                    if codeSent { await model.verify(email: email, code: code) }
                    else { codeSent = await model.sendCode(to: email) }
                }
            } label: {
                Text(codeSent ? "Sign in" : "Email me a code")
                    .font(AureaTheme.body(15, weight: .semibold))
                    .frame(maxWidth: .infinity).padding(.vertical, 12)
                    .background(Capsule().fill(AureaTheme.primary))
                    .foregroundStyle(AureaTheme.background)
            }
            .buttonStyle(.plain)
            .disabled(model.busy || email.isEmpty || (codeSent && code.count < 6))

            if codeSent {
                Button("Use a different email") { codeSent = false; code = ""; model.message = nil }
                    .font(AureaTheme.body(13)).foregroundStyle(AureaTheme.secondary).buttonStyle(.plain)
            }
            if let message = model.message {
                Text(message).font(AureaTheme.body(13)).foregroundStyle(AureaTheme.muted)
            }
            Spacer()
            Spacer()
        }
        .padding(28)
        .frame(maxWidth: 460)
    }

    private func field(_ title: String, text: Binding<String>, isEmail: Bool) -> some View {
        TextField(title, text: text)
            .textFieldStyle(.plain)
            .font(AureaTheme.body(16))
            .autocorrectionDisabled()
            #if os(iOS)
            .textInputAutocapitalization(.never)
            .keyboardType(isEmail ? UIKeyboardType.emailAddress : UIKeyboardType.numberPad)
            .textContentType(isEmail ? UITextContentType.emailAddress : UITextContentType.oneTimeCode)
            #endif
            .padding(.horizontal, 14).padding(.vertical, 12)
            .background(RoundedRectangle(cornerRadius: 12).fill(AureaTheme.card))
            .overlay(RoundedRectangle(cornerRadius: 12).strokeBorder(AureaTheme.hairline))
    }
}

// MARK: - Today

struct TodayScreen: View {
    @EnvironmentObject private var model: AppModel

    var body: some View {
        NavigationStack {
            ScrollView {
                if let today = model.today {
                    VStack(alignment: .leading, spacing: 26) {
                        VStack(alignment: .leading, spacing: 4) {
                            Text(today.weekdayTitle).font(AureaTheme.heading(34)).foregroundStyle(AureaTheme.primary)
                            Text(today.dateTitle.uppercased()).font(AureaTheme.label(11)).tracking(1.4).foregroundStyle(AureaTheme.muted)
                            ProgressLine(model: today).padding(.top, 8)
                        }
                        if let message = model.message {
                            Text(message).font(AureaTheme.body(13)).foregroundStyle(AureaTheme.danger)
                        }
                        section("To do", count: today.tasksLeft, add: .task) {
                            if today.tasks.isEmpty { emptyLine("Nothing waiting. Your day has breathing room ✦") }
                            ForEach(today.tasks) { task in
                                row(done: task.done, title: task.title, detail: task.overdue ? "Overdue" : task.categoryName, detailIsWarning: task.overdue, dot: task.colorHex) {
                                    await model.perform(.toggleTask(id: task.id, day: today.dayKey))
                                }
                            }
                        }
                        section("Schedule", count: nil, add: nil) {
                            if today.schedule.isEmpty { emptyLine("Nothing scheduled") }
                            ForEach(today.schedule) { item in
                                scheduleRow(item, today: today)
                            }
                        }
                        if !today.habits.isEmpty {
                            section("Routines", count: today.habits.filter { !$0.done }.count, add: nil) {
                                ForEach(today.habits) { habit in
                                    row(done: habit.done, title: habit.name, detail: habit.timeLabel, detailIsWarning: false, dot: habit.colorHex) {
                                        await model.perform(.toggleHabit(id: habit.id, day: today.dayKey))
                                    }
                                }
                            }
                        }
                        section("Menu", count: nil, add: nil) {
                            if today.meals.isEmpty { emptyLine("No meals planned today") }
                            ForEach(today.meals) { meal in
                                HStack(alignment: .firstTextBaseline) {
                                    Text(meal.slotLabel.uppercased()).font(AureaTheme.label(10)).tracking(1).foregroundStyle(AureaTheme.muted).frame(width: 86, alignment: .leading)
                                    Text(meal.title).font(AureaTheme.heading(16))
                                    Spacer()
                                    if let time = meal.timeLabel { Text(time).font(AureaTheme.body(12)).foregroundStyle(AureaTheme.faint) }
                                }
                                .padding(.vertical, 4)
                            }
                        }
                        section("Groceries", count: today.groceriesLeft.count, add: .grocery) {
                            if today.groceries.isEmpty { emptyLine("List is clear ✦") }
                            ForEach(today.groceries) { item in
                                row(done: item.checked, title: item.name, detail: item.amount, detailIsWarning: false, dot: nil) {
                                    await model.perform(.toggleGrocery(key: item.key, manualId: item.manualId, weekStart: today.weekStart))
                                }
                            }
                        }
                    }
                    .padding(.horizontal, 22).padding(.vertical, 18)
                    .frame(maxWidth: 640, alignment: .leading)
                }
            }
            .refreshable { await model.reload() }
            .background(AureaTheme.background)
            .toolbar {
                ToolbarItem(placement: .primaryAction) {
                    Menu {
                        Button("Add task", systemImage: "checklist") { model.addKind = .task }
                        Button("Add grocery", systemImage: "cart") { model.addKind = .grocery }
                        Button("Refresh", systemImage: "arrow.clockwise") { Task { await model.reload() } }
                        Link(destination: AureaConfig.webURL) { Label("Open Aurea on the web", systemImage: "safari") }
                        Divider()
                        Button(signOutTitle, systemImage: "rectangle.portrait.and.arrow.right", role: .destructive) { model.signOut() }
                    } label: {
                        Image(systemName: model.busy ? "ellipsis" : "plus")
                    }
                }
            }
        }
        .sheet(item: $model.addKind) { kind in
            AddSheet(kind: kind)
        }
        .task { await model.reload() }
    }

    private var signOutTitle: String {
        if let email = model.email { return "Sign out (\(email))" }
        return "Sign out"
    }

    @ViewBuilder
    private func section<Content: View>(_ title: String, count: Int?, add: AddKind?, @ViewBuilder content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 6) {
                Text(title.uppercased()).font(AureaTheme.label(11)).tracking(1.2).foregroundStyle(AureaTheme.secondary)
                if let count { Text("\(count)").font(AureaTheme.label(11)).foregroundStyle(AureaTheme.faint) }
                Spacer()
                if let add {
                    Button { model.addKind = add } label: {
                        Image(systemName: "plus").font(.system(size: 12, weight: .semibold))
                            .frame(width: 26, height: 26).background(Circle().fill(AureaTheme.sidebar))
                    }
                    .buttonStyle(.plain).foregroundStyle(AureaTheme.primary)
                }
            }
            Rectangle().fill(AureaTheme.hairline).frame(height: 0.5)
            content()
        }
    }

    private func row(done: Bool, title: String, detail: String?, detailIsWarning: Bool, dot: String?, toggle: @escaping () async -> Void) -> some View {
        Button {
            Task { await toggle() }
        } label: {
            HStack(spacing: 10) {
                CheckCircle(done: done, size: 20, tint: dot)
                Text(title).font(AureaTheme.body(15))
                    .foregroundStyle(done ? AureaTheme.faint : AureaTheme.ink)
                    .strikethrough(done, color: AureaTheme.faint)
                Spacer()
                if let detail, !detail.isEmpty {
                    Text(detail).font(AureaTheme.body(12)).foregroundStyle(detailIsWarning ? AureaTheme.danger : AureaTheme.muted)
                }
            }
            .padding(.vertical, 5)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .disabled(model.busy)
    }

    @ViewBuilder
    private func scheduleRow(_ item: ScheduleRow, today: TodayModel) -> some View {
        let isNow = item.id == today.current?.id
        HStack(spacing: 10) {
            Text(item.timeLabel).font(AureaTheme.body(12)).monospacedDigit()
                .foregroundStyle(isNow ? AureaTheme.accent : AureaTheme.muted)
                .frame(width: 70, alignment: .leading)
            RoundedRectangle(cornerRadius: 2).fill(isNow ? AureaTheme.accent : AureaTheme.swatch(item.colorHex)).frame(width: 3, height: 26)
            Text(item.title).font(AureaTheme.body(15))
                .foregroundStyle(item.done ? AureaTheme.faint : AureaTheme.ink)
                .strikethrough(item.done, color: AureaTheme.faint)
            Spacer()
            if let target = item.targetId, item.kind == .task || item.kind == .habit {
                Button {
                    Task {
                        await model.perform(item.kind == .task ? .toggleTask(id: target, day: today.dayKey) : .toggleHabit(id: target, day: today.dayKey))
                    }
                } label: { CheckCircle(done: item.done, size: 20) }
                .buttonStyle(.plain)
                .disabled(model.busy)
            }
        }
        .padding(.vertical, 3)
        .opacity(!item.isAllDay && max(item.end, item.start) < today.nowMinutes && !isNow ? 0.55 : 1)
    }

    private func emptyLine(_ text: String) -> some View {
        Text(text).font(AureaTheme.body(14)).italic().foregroundStyle(AureaTheme.muted).padding(.vertical, 4)
    }
}

// MARK: - Quick add

struct AddSheet: View {
    @EnvironmentObject private var model: AppModel
    @Environment(\.dismiss) private var dismiss
    @State var kind: AddKind
    @State private var text = ""
    @FocusState private var focused: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            Picker("Add to", selection: $kind) {
                Text("Task for today").tag(AddKind.task)
                Text("Groceries").tag(AddKind.grocery)
            }
            .pickerStyle(.segmented)

            TextField(kind == .task ? "What needs doing?" : "What do you need?", text: $text)
                .textFieldStyle(.plain)
                .font(AureaTheme.heading(22))
                .focused($focused)
                .onSubmit(save)

            HStack {
                Button("Cancel") { dismiss() }.buttonStyle(.plain).foregroundStyle(AureaTheme.secondary)
                Spacer()
                Button(action: save) {
                    Text("Add").font(AureaTheme.body(15, weight: .semibold))
                        .padding(.horizontal, 22).padding(.vertical, 10)
                        .background(Capsule().fill(AureaTheme.primary))
                        .foregroundStyle(AureaTheme.background)
                }
                .buttonStyle(.plain)
                .disabled(text.trimmingCharacters(in: .whitespaces).isEmpty || model.busy)
            }
            Spacer(minLength: 0)
        }
        .padding(24)
        .background(AureaTheme.background)
        .presentationDetents([.height(230)])
        .onAppear { focused = true }
        #if os(macOS)
        .frame(width: 380)
        #endif
    }

    private func save() {
        let value = text
        guard !value.trimmingCharacters(in: .whitespaces).isEmpty else { return }
        Task {
            await model.add(value, kind: kind)
            dismiss()
        }
    }
}

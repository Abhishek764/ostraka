import SwiftUI

struct ChatView: View {
    @Environment(ChatStore.self) private var store
    @Environment(\.scenePhase) private var phase
    let friend: Person
    @State private var showsPerson = false

    private var messages: [Message] { store.conversations[friend.address] ?? [] }
    private var outbox: [Outgoing] { store.outbox[friend.address] ?? [] }

    var body: some View {
        ScrollView {
            LazyVStack(spacing: 8) {
                ForEach(Array(messages.enumerated()), id: \.offset) { index, message in
                    if index == 0 || !Calendar.current.isDate(messages[index - 1].sentAt, inSameDayAs: message.sentAt) {
                        DayLabel(date: message.sentAt)
                    }
                    Bubble(text: message.text, isOwn: message.sender == store.account) {
                        Text(message.sentAt.formatted(date: .omitted, time: .shortened)).foregroundStyle(Theme.muted)
                    }
                }
                ForEach(outbox) { message in
                    Bubble(text: message.text, isOwn: true) { OutgoingStatus(message: message, friend: friend.address) }
                }
            }
            .padding(14)
        }
        .defaultScrollAnchor(.bottom)
        .scrollDismissesKeyboard(.interactively)
        .background(Theme.paperGreen)
        .overlay {
            if messages.isEmpty && outbox.isEmpty {
                Text("Nothing here yet. Write the first message to \(friend.name).")
                    .foregroundStyle(Theme.muted).multilineTextAlignment(.center).padding(32)
            }
        }
        .safeAreaInset(edge: .top, spacing: 0) { StaleNotice(isStale: store.isStale) }
        .safeAreaInset(edge: .bottom, spacing: 0) { Composer { store.send($0, to: friend.address) } }
        .navigationTitle(friend.name)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar(.hidden, for: .tabBar)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button { showsPerson = true } label: {
                    AvatarView(name: friend.name, address: friend.address, avatar: store.profiles[friend.address]?.avatar, size: 34)
                }
                .accessibilityLabel("Profile of \(friend.name)")
            }
        }
        .sheet(isPresented: $showsPerson) { PersonSheet(friend: friend) }
        // Read means it was on screen, not that it arrived while the app was in the background.
        .onChange(of: messages.count, initial: true) { markRead() }
        .onChange(of: phase) { markRead() }
    }

    private func markRead() {
        if phase == .active { store.markRead(friend.address) }
    }
}

private struct DayLabel: View {
    let date: Date
    private static let format: DateFormatter = {
        let formatter = DateFormatter()
        formatter.dateStyle = .long
        formatter.doesRelativeDateFormatting = true
        return formatter
    }()

    var body: some View {
        Text(Self.format.string(from: date)).font(.footnote.weight(.medium)).foregroundStyle(Theme.muted).padding(.vertical, 8)
    }
}

private struct Bubble<Status: View>: View {
    let text: String
    let isOwn: Bool
    @ViewBuilder let status: Status

    var body: some View {
        VStack(alignment: isOwn ? .trailing : .leading, spacing: 3) {
            Text(text).textSelection(.enabled).foregroundStyle(Theme.ink)
                .padding(.horizontal, 14).padding(.vertical, 10)
                .background(isOwn ? Theme.accentSoft : Theme.light, in: .rect(cornerRadius: 14))
            status.font(.caption)
        }
        .frame(maxWidth: 310, alignment: isOwn ? .trailing : .leading)
        .frame(maxWidth: .infinity, alignment: isOwn ? .trailing : .leading)
    }
}

private struct OutgoingStatus: View {
    @Environment(ChatStore.self) private var store
    let message: Outgoing
    let friend: String

    var body: some View {
        switch message.stage {
        case .signing: Text("Sending…").foregroundStyle(Theme.muted)
        case .mining: Text("Waiting for a block…").foregroundStyle(Theme.muted)
        case .failed(let reason):
            Text(reason).foregroundStyle(Theme.error).multilineTextAlignment(.trailing)
            HStack(spacing: 20) {
                Button("Discard") { store.discard(message, to: friend) }
                Button("Send again") { store.retry(message, to: friend) }
            }
            .font(.subheadline.weight(.medium)).frame(minHeight: 44)
        }
    }
}

private struct Composer: View {
    let onSend: (String) -> Void
    @State private var draft = ""

    var body: some View {
        HStack(alignment: .bottom, spacing: 10) {
            TextField("Write a public message", text: $draft, axis: .vertical)
                .lineLimit(1...5).padding(.horizontal, 12).padding(.vertical, 11)
                .background(Theme.light, in: .rect(cornerRadius: 12))
                .overlay(RoundedRectangle(cornerRadius: 12).stroke(Theme.muted))
            Button {
                onSend(draft.trimmed)
                draft = ""
            } label: {
                Image(systemName: "paperplane.fill").foregroundStyle(Theme.light).frame(width: 44, height: 44)
                    .background(Theme.accent, in: .rect(cornerRadius: 12))
            }
            .accessibilityLabel("Send")
            .disabled(draft.trimmed.isEmpty)
            .opacity(draft.trimmed.isEmpty ? 0.5 : 1)
        }
        .padding(12)
        .background(Theme.paper)
    }
}

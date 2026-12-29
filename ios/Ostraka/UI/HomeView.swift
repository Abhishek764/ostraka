import SwiftUI

private enum HomeSheet: Identifiable {
    case account
    /// Nil means the person types an address.
    case addFriend(Person?)

    var id: String {
        switch self {
        case .account: "account"
        case .addFriend(let person): "add-\(person?.address ?? "")"
        }
    }
}

private enum HomeTab { case chats, people }

struct HomeView: View {
    @Environment(ChatStore.self) private var store
    @State private var tab = HomeTab.chats
    @State private var path: [String] = []
    @State private var sheet: HomeSheet?

    var body: some View {
        TabView(selection: $tab) {
            NavigationStack(path: $path) {
                ChatsView(onAdd: { sheet = .addFriend(nil) }, onFindPeople: { tab = .people })
                    .toolbar { accountButton }
                    .navigationDestination(for: String.self) { address in
                        if let friend = store.friends.first(where: { $0.address == address }) { ChatView(friend: friend) }
                    }
            }
            .tabItem { Label("Chats", systemImage: "bubble.left.and.bubble.right") }
            .tag(HomeTab.chats)

            NavigationStack {
                PeopleView(onOpen: { path = [$0]; tab = .chats }, onAdd: { sheet = .addFriend($0) })
                    .toolbar { accountButton }
            }
            .tabItem { Label("People", systemImage: "person.2") }
            .tag(HomeTab.people)
        }
        .preferredColorScheme(.light)
        .sheet(item: $sheet) { sheet in
            switch sheet {
            case .account: AccountSheet()
            case .addFriend(let person): AddFriendSheet(person: person)
            }
        }
    }

    private var accountButton: some ToolbarContent {
        ToolbarItem(placement: .topBarTrailing) {
            Button { sheet = .account } label: {
                AvatarView(name: store.myName, address: store.account, avatar: store.profiles[store.account]?.avatar, size: 34)
            }
            .accessibilityLabel("Your account")
        }
    }
}

private struct ChatsView: View {
    @Environment(ChatStore.self) private var store
    let onAdd: () -> Void
    let onFindPeople: () -> Void

    private var newestFirst: [Person] {
        func last(_ friend: Person) -> Date { store.conversations[friend.address]?.last?.sentAt ?? .distantPast }
        return store.friends.sorted { last($0) > last($1) }
    }

    var body: some View {
        List(newestFirst) { friend in
            NavigationLink(value: friend.address) { ChatRow(friend: friend) }.listRowBackground(Theme.paper)
        }
        .listStyle(.plain)
        .scrollContentBackground(.hidden)
        .background(Theme.paper)
        .overlay {
            if store.friends.isEmpty {
                ContentUnavailableView {
                    Label("No chats yet", systemImage: "bubble.left.and.bubble.right")
                } description: {
                    Text("Add a friend to start one. They need an Ostraka account too.")
                } actions: {
                    Button("Find people", action: onFindPeople).buttonStyle(.borderedProminent)
                }
            }
        }
        .safeAreaInset(edge: .top, spacing: 0) { StaleNotice(isStale: store.isStale) }
        .navigationTitle("Ostraka")
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button("Add a friend", systemImage: "plus", action: onAdd)
            }
        }
    }
}

private struct ChatRow: View {
    @Environment(ChatStore.self) private var store
    let friend: Person

    var body: some View {
        let last = store.conversations[friend.address]?.last
        let unread = store.unread(friend.address)
        PersonRow(person: friend) {
            Text(preview(last)).font(.subheadline).lineLimit(1)
                .foregroundStyle(unread > 0 ? Theme.ink : Theme.muted).fontWeight(unread > 0 ? .medium : nil)
        } trailing: {
            VStack(alignment: .trailing, spacing: 4) {
                if let last { Text(listTime(last.sentAt)).font(.caption).foregroundStyle(Theme.muted) }
                if unread > 0 {
                    Text("\(unread)").font(.caption.weight(.semibold)).foregroundStyle(Theme.light)
                        .padding(.horizontal, 7).padding(.vertical, 2).background(Theme.accent, in: .capsule)
                        .accessibilityLabel("\(unread) unread")
                }
            }
        }
    }

    private func preview(_ message: Message?) -> String {
        guard let message else { return "No messages yet" }
        return message.sender == store.account ? "You: \(message.text)" : message.text
    }

    /// Time for today's messages, the day for anything older.
    private func listTime(_ date: Date) -> String {
        Calendar.current.isDateInToday(date)
            ? date.formatted(date: .omitted, time: .shortened)
            : date.formatted(.dateTime.day().month(.abbreviated))
    }
}

private struct PeopleView: View {
    @Environment(ChatStore.self) private var store
    @State private var query = ""
    let onOpen: (String) -> Void
    let onAdd: (Person) -> Void

    var body: some View {
        let shown = store.users.filter { matches(query, $0.name, $0.address) }
        let friends = Set(store.friends.map(\.address))
        List(shown) { person in
            PersonRow(person: person) {
                if let bio = store.profiles[person.address]?.bio, !bio.isEmpty {
                    Text(bio).font(.subheadline).lineLimit(1)
                }
                Text(shortAddress(person.address)).font(.system(.caption, design: .monospaced)).foregroundStyle(Theme.muted)
            } trailing: {
                if person.address == store.account {
                    Text("You").foregroundStyle(Theme.muted)
                } else if friends.contains(person.address) {
                    Button("Open chat") { onOpen(person.address) }.accessibilityLabel("Open chat with \(person.name)")
                } else {
                    Button("Add friend") { onAdd(person) }.accessibilityLabel("Add \(person.name) as a friend")
                }
            }
            .buttonStyle(.borderless)
            .listRowBackground(Theme.paper)
        }
        .listStyle(.plain)
        .scrollContentBackground(.hidden)
        .background(Theme.paper)
        .overlay { if shown.isEmpty { ContentUnavailableView.search(text: query) } }
        .safeAreaInset(edge: .top, spacing: 0) { StaleNotice(isStale: store.isStale) }
        .searchable(text: $query, prompt: "Search people")
        .navigationTitle("People")
    }
}

private struct PersonRow<Detail: View, Trailing: View>: View {
    @Environment(ChatStore.self) private var store
    let person: Person
    @ViewBuilder let detail: Detail
    @ViewBuilder let trailing: Trailing

    var body: some View {
        HStack(spacing: 14) {
            AvatarView(name: person.name, address: person.address, avatar: store.profiles[person.address]?.avatar)
            VStack(alignment: .leading, spacing: 2) {
                Text(person.name).font(.headline).lineLimit(1)
                detail
            }
            Spacer(minLength: 8)
            trailing
        }
        .padding(.vertical, 4)
    }
}

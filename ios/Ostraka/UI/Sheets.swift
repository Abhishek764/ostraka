import PhotosUI
import SwiftUI

let maxNameLength = 40
// At most three bytes for each UTF-16 unit, which fits the 480 bytes the contract allows.
private let maxBioLength = 160

extension Binding where Value == String {
    /// Counts UTF-16 units, as the website does.
    func limited(to length: Int) -> Binding {
        Binding {
            wrappedValue
        } set: { text in
            var kept = text
            while kept.utf16.count > length { kept.removeLast() }
            wrappedValue = kept
        }
    }
}

private struct Sheet<Content: View>: View {
    @Environment(\.dismiss) private var dismiss
    let title: String
    @ViewBuilder let content: Content

    var body: some View {
        NavigationStack {
            Form { content }
                .scrollContentBackground(.hidden).background(Theme.paper)
                .navigationTitle(title).navigationBarTitleDisplayMode(.inline)
                .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Close") { dismiss() } } }
        }
        .tint(Theme.accent)
    }
}

struct AddFriendSheet: View {
    @Environment(ChatStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    let person: Person?
    @State private var job = Job()
    @State private var address: String
    @State private var name: String

    init(person: Person?) {
        self.person = person
        _address = State(initialValue: person?.address ?? "")
        _name = State(initialValue: person?.name ?? "")
    }

    private var isValid: Bool { address.trimmed.wholeMatch(of: /0x[0-9a-fA-F]{40}/) != nil }

    var body: some View {
        Sheet(title: "Add a friend") {
            Section {
                TextField("Wallet address", text: $address, axis: .vertical)
                    .font(.system(.body, design: .monospaced)).textInputAutocapitalization(.never).autocorrectionDisabled()
                    .disabled(person != nil)
            } footer: {
                if !address.isEmpty && !isValid {
                    Text("An address starts with 0x and has 42 characters.").foregroundStyle(Theme.error)
                }
            }
            Section {
                TextField("Name", text: $name.limited(to: maxNameLength))
            } footer: {
                Text("Only names this person in your list. It is stored in public.")
            }
            Section {
                ErrorText(message: job.error)
                Button(job.isBusy ? "Waiting for a block…" : "Add friend") {
                    job.run {
                        try await store.addFriend(address: address.trimmed, name: name.trimmed)
                        dismiss()
                    }
                }
                .disabled(!isValid || name.trimmed.isEmpty)
            }
        }
        .disabled(job.isBusy)
        .interactiveDismissDisabled(job.isBusy)
    }
}

private struct ProfileHead: View {
    @Environment(ChatStore.self) private var store
    let name: String
    let address: String

    var body: some View {
        let profile = store.profiles[address]
        HStack(spacing: 16) {
            AvatarView(name: name, address: address, avatar: profile?.avatar, size: 80)
            Text(profile.map(\.bio).flatMap { $0.isEmpty ? nil : $0 } ?? "No bio yet.")
        }
    }
}

/// A friend's profile. You named them yourself, so it also shows the name they chose.
struct PersonSheet: View {
    @Environment(ChatStore.self) private var store
    let friend: Person

    var body: some View {
        Sheet(title: friend.name) {
            ProfileHead(name: friend.name, address: friend.address)
            Section("Name they chose") { Text(store.name(of: friend.address) ?? friend.name) }
            Section("Wallet address") { CopyableAddress(address: friend.address) }
        }
    }
}

struct AccountSheet: View {
    @Environment(ChatStore.self) private var store
    @Environment(\.scenePhase) private var phase
    @State private var showsPhrase = false

    var body: some View {
        Sheet(title: store.myName) {
            Section {
                ProfileHead(name: store.myName, address: store.account)
                if let profile = store.profiles[store.account] {
                    NavigationLink("Edit profile") { ProfileForm(name: store.myName, stored: profile) }
                }
            }
            Section("Your address") { CopyableAddress(address: store.account) }
            Section("Network") { Text(Config.current.chainName) }
            Section {
                // Leaving the app hides it, so it is not in the picture the app switcher keeps.
                if showsPhrase && phase == .active {
                    Text(store.recoveryPhrase).font(.system(.body, design: .monospaced)).textSelection(.enabled)
                        .accessibilityIdentifier("phrase")
                }
                Button(showsPhrase ? "Hide recovery phrase" : "Show recovery phrase") { showsPhrase.toggle() }
            } header: {
                Text("Recovery phrase")
            } footer: {
                Text("Your account lives on this phone. Write down these 12 words, or you lose the account with the phone. Anyone who has them can use the account.")
            }
        }
    }
}

private struct ProfileForm: View {
    @Environment(ChatStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    let oldName: String
    let stored: Profile
    @State private var job = Job()
    @State private var name: String
    @State private var bio: String
    @State private var avatar: Data

    init(name: String, stored: Profile) {
        oldName = name
        self.stored = stored
        _name = State(initialValue: name)
        _bio = State(initialValue: stored.bio)
        _avatar = State(initialValue: stored.avatar)
    }

    var body: some View {
        Form {
            AvatarPicker(name: name, address: store.account, avatar: $avatar)
            Section {
                TextField("Your name", text: $name.limited(to: maxNameLength))
            } header: {
                Text("Your name")
            } footer: {
                Text("Friends who already added you keep the name they saved.")
            }
            Section {
                TextField("Bio", text: $bio.limited(to: maxBioLength), axis: .vertical)
            } header: {
                Text("Bio")
            } footer: {
                Text("\(bio.utf16.count) of \(maxBioLength) characters")
            }
            Section {
                ErrorText(message: job.error)
                Button(job.isBusy ? "Waiting for a block…" : "Save profile", action: save).disabled(name.trimmed.isEmpty)
            } footer: {
                Text("Your profile is public. Old versions stay in the chain’s history, even after you change it.")
            }
        }
        .scrollContentBackground(.hidden).background(Theme.paper)
        .navigationTitle("Edit profile").navigationBarTitleDisplayMode(.inline)
        .navigationBarBackButtonHidden(job.isBusy)
        .disabled(job.isBusy)
        .interactiveDismissDisabled(job.isBusy)
    }

    private func save() {
        let isNewAvatar = avatar != stored.avatar
        if name.trimmed == oldName && bio.trimmed == stored.bio && !isNewAvatar { return dismiss() }
        job.run {
            try await store.saveProfile(name: name.trimmed, bio: bio.trimmed, avatar: isNewAvatar ? avatar : nil)
            dismiss()
        }
    }
}

private struct AvatarPicker: View {
    let name: String
    let address: String
    @Binding var avatar: Data
    @State private var picked: PhotosPickerItem?
    @State private var error = ""

    var body: some View {
        Section {
            AvatarView(name: name, address: address, avatar: avatar, size: 80)
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 48), spacing: 8)], spacing: 8) {
                choice("First letter of your name", Data()) { Text(firstLetter(of: name)).fontWeight(.semibold) }
                ForEach(designs.indices, id: \.self) { index in
                    choice(designs[index], Data([UInt8(index)])) { DesignMark(index: index).frame(width: 26, height: 26) }
                }
            }
            PhotosPicker("Use a picture", selection: $picked, matching: .images)
        } header: {
            Text("Avatar")
        } footer: {
            Text(error.isEmpty
                ? "A design costs very little gas. A picture is shrunk to 96 pixels first and costs far more."
                : error
            )
            .foregroundStyle(error.isEmpty ? Theme.muted : Theme.error)
        }
        .onChange(of: picked) { _, item in
            guard let item else { return }
            Task { await use(item) }
        }
    }

    private func use(_ item: PhotosPickerItem) async {
        error = ""
        // Cleared so that choosing the same picture again still counts as a change.
        defer { picked = nil }
        do {
            guard let file = try await item.loadTransferable(type: Data.self) else {
                throw AppError("Could not open that file. Try another picture.")
            }
            avatar = try Ostraka.avatar(from: file)
        } catch {
            self.error = error.localizedDescription
        }
    }

    private func choice(_ label: String, _ value: Data, @ViewBuilder mark: () -> some View) -> some View {
        let isSelected = avatar == value
        return Button { avatar = value } label: {
            mark().foregroundStyle(Theme.ink).frame(width: 48, height: 48)
                .overlay(
                    RoundedRectangle(cornerRadius: 12)
                        .stroke(isSelected ? Theme.accent : Theme.rule, lineWidth: isSelected ? 2 : 1)
                )
        }
        .buttonStyle(.plain)
        .accessibilityLabel(label)
        .accessibilityAddTraits(isSelected ? .isSelected : [])
    }
}

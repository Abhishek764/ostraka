import SwiftUI

private let facts = [
    ("wallet.pass", "Your wallet is the login", "It is made on this phone. No password, no email address."),
    ("cube", "Each message is a transaction", "It goes out when you tap send, and your wallet pays the gas."),
    ("eye", "Anyone can read it, for good", "Nothing here is encrypted, and nothing can be deleted."),
]

/// The next step a person has to take before they can chat.
struct GateView: View {
    @Environment(ChatStore.self) private var store
    private let network = Config.current.chainName

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                Text("Ostraka").font(.title3.weight(.semibold)).padding(.bottom, 24)
                switch store.screen {
                case .starting, .ready:
                    ProgressView().controlSize(.large).tint(Theme.fieldInk).accessibilityLabel("Opening your chats")
                case .noWallet: NoWallet()
                case .needsAccount: CreateAccount()
                case .noContract:
                    Step(
                        title: "Ostraka is not open yet",
                        text: "The chat contract is not on \(network) yet. Your wallet is saved on this phone. Check again later."
                    ) { reload("Check again") }
                case .walletLocked:
                    Step(
                        title: "Could not open your wallet",
                        text: "This phone did not unlock the saved recovery phrase. Unlock the phone or restart it, then try again."
                    ) { reload("Try again") }
                case .offline:
                    Step(title: "Could not reach the network", text: "Check your internet connection, then try again.") {
                        reload("Try again")
                    }
                }
            }
            .frame(maxWidth: 480, alignment: .leading)
            .padding(24)
            .frame(maxWidth: .infinity)
        }
        .foregroundStyle(Theme.fieldInk)
        .tint(Theme.clay)
        .background(Theme.field)
        // Keeps the clock and the battery readable on the dark ground.
        .preferredColorScheme(.dark)
    }

    private func reload(_ label: String) -> some View {
        Button(label) { Task { await store.open() } }.buttonStyle(.field)
    }
}

private extension ButtonStyle where Self == PrimaryButtonStyle {
    static var field: PrimaryButtonStyle { PrimaryButtonStyle(fill: Theme.clay, ink: Theme.ink) }
}

private struct Step<Actions: View>: View {
    let title: String
    let text: String
    @ViewBuilder let actions: Actions

    var body: some View {
        Text(title).font(.system(size: 42, weight: .bold)).fixedSize(horizontal: false, vertical: true)
            .accessibilityAddTraits(.isHeader)
        Text(text).foregroundStyle(Theme.fieldMuted)
        VStack(alignment: .leading, spacing: 12) { actions }
    }
}

private struct FieldEntry: ViewModifier {
    func body(content: Content) -> some View {
        content.padding(14).overlay(RoundedRectangle(cornerRadius: 12).stroke(Theme.fieldMuted))
    }
}

private struct NoWallet: View {
    @Environment(ChatStore.self) private var store
    @State private var job = Job()
    @State private var isRestoring = false
    @State private var phrase = ""
    @Environment(\.scenePhase) private var phase

    var body: some View {
        if isRestoring {
            Step(title: "Restore your wallet", text: "Type the 12 words you wrote down, in order.") {
                TextField("Recovery phrase", text: $phrase, axis: .vertical)
                    .textInputAutocapitalization(.never).autocorrectionDisabled().keyboardType(.asciiCapable)
                    // Leaving the app hides it, so it is not in the picture the app switcher keeps.
                    .opacity(phase == .active ? 1 : 0)
                    .modifier(FieldEntry())
                Text("Only use a wallet made for Ostraka, never one that holds real money.")
                    .font(.footnote).foregroundStyle(Theme.fieldMuted)
                ErrorText(message: job.error, color: Theme.fieldError)
                Button(job.isBusy ? "Restoring…" : "Restore wallet") {
                    job.run { try await store.restoreWallet(phrase) }
                }
                .buttonStyle(.field).disabled(job.isBusy || phrase.trimmed.isEmpty)
                Button("Back") {
                    isRestoring = false
                    job.error = ""
                }
                .buttonStyle(PlainButtonStyle(border: Theme.fieldMuted)).disabled(job.isBusy)
            }
        } else {
            Step(
                title: "Write it once. It stays.",
                text: "Message friends from a wallet made on this phone. Every word is kept on the chain, in public."
            ) {
                Button(job.isBusy ? "Making your wallet…" : "Create a wallet") {
                    job.run { try await store.createWallet() }
                }
                .buttonStyle(.field).disabled(job.isBusy)
                Button("Restore a wallet") { isRestoring = true }
                    .buttonStyle(PlainButtonStyle(border: Theme.fieldMuted)).disabled(job.isBusy)
                ErrorText(message: job.error, color: Theme.fieldError)
            }
        }
        Divider().overlay(Theme.fieldRule).padding(.top, 12)
        ForEach(facts, id: \.0) { icon, fact, detail in
            HStack(alignment: .top, spacing: 14) {
                Image(systemName: icon).font(.title3).frame(width: 28).accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 2) {
                    Text(fact).font(.headline)
                    Text(detail).font(.subheadline).foregroundStyle(Theme.fieldMuted)
                }
            }
        }
    }
}

private struct CreateAccount: View {
    @Environment(ChatStore.self) private var store
    @Environment(\.openURL) private var openURL
    @State private var job = Job()
    @State private var name = ""

    var body: some View {
        if store.balance == 0 {
            Step(
                title: "Get some free test ETH",
                text: "Every change on the chain costs a little gas. On \(Config.current.chainName) that is test money, and it is free. Copy your address, then paste it into a faucet."
            ) {
                CopyableAddress(address: store.account)
                Button("Find a faucet") { openURL(Config.faucet) }.buttonStyle(.field)
                HStack(spacing: 12) {
                    ProgressView().tint(Theme.fieldInk)
                    Text("Waiting for it to arrive…").foregroundStyle(Theme.fieldMuted)
                }
            }
        } else {
            Step(
                title: "Choose the name friends will see",
                text: "One name per wallet. It is public. You can change it later and add a picture."
            ) {
                TextField("Your name", text: $name.limited(to: maxNameLength)).modifier(FieldEntry()).disabled(job.isBusy)
                ErrorText(message: job.error, color: Theme.fieldError)
                Button(job.isBusy ? "Waiting for a block…" : "Create account") {
                    job.run { try await store.createAccount(name: name.trimmed) }
                }
                .buttonStyle(.field).disabled(job.isBusy || name.trimmed.isEmpty || store.balance == nil)
            }
        }
    }
}

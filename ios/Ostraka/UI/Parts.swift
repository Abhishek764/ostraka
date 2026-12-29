import SwiftUI
import UIKit

/// Runs one task at a time and keeps what went wrong with it.
@MainActor
@Observable
final class Job {
    private(set) var isBusy = false
    var error = ""

    func run(_ action: @escaping () async throws -> Void) {
        guard !isBusy else { return }
        isBusy = true
        error = ""
        Task {
            do { try await action() } catch { self.error = error.localizedDescription }
            isBusy = false
        }
    }
}

struct CopyableAddress: View {
    let address: String
    @State private var isCopied = false

    var body: some View {
        HStack {
            // Zero-width spaces let it wrap anywhere. Without them iOS adds a hyphen that is not in the address.
            Text(address.map(String.init).joined(separator: "\u{200B}"))
                .font(.system(.subheadline, design: .monospaced))
                .accessibilityLabel(address).accessibilityIdentifier("address")
            Spacer()
            Button {
                UIPasteboard.general.string = address
                isCopied = true
            } label: {
                Image(systemName: isCopied ? "checkmark" : "doc.on.doc").frame(width: 44, height: 44)
            }
            .accessibilityLabel(isCopied ? "Address copied" : "Copy address")
        }
        .task(id: isCopied) {
            guard isCopied else { return }
            try? await Task.sleep(for: .seconds(2))
            isCopied = false
        }
    }
}

struct ErrorText: View {
    let message: String
    var color = Theme.error
    var body: some View {
        if !message.isEmpty { Text(message).font(.subheadline).foregroundStyle(color) }
    }
}

struct StaleNotice: View {
    let isStale: Bool
    var body: some View {
        if isStale {
            Text("No connection. New messages will show when it is back.")
                .font(.footnote).foregroundStyle(Theme.light)
                .frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal).padding(.vertical, 6)
                .background(Theme.error)
        }
    }
}

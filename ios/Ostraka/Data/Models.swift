import Foundation

struct Person: Hashable, Identifiable {
    let name: String
    let address: String
    var id: String { address }
}

struct Message: Equatable {
    let sender: String
    let text: String
    let sentAt: Date
}

struct Profile {
    let bio: String
    let avatar: Data
}

/// The life of an outgoing message, before the chain has it.
enum Stage: Equatable {
    case signing
    case mining
    case failed(String)
}

struct Outgoing: Identifiable, Equatable {
    let id: Int
    let text: String
    var stage: Stage
}

/// Messages from the friend that are newer than your last visit and your last reply.
func countUnread(_ messages: [Message], from friend: String, readCount: Int) -> Int {
    let lastOwn = messages.lastIndex { $0.sender != friend }.map { $0 + 1 } ?? 0
    // Messages are never deleted, so a higher count was saved on a chain since reset.
    let visited = readCount > messages.count ? 0 : readCount
    return messages.count - max(visited, lastOwn)
}

func shortAddress(_ address: String) -> String { "\(address.prefix(6))…\(address.suffix(4))" }

func matches(_ query: String, _ fields: String...) -> Bool {
    let needle = query.trimmed
    return needle.isEmpty || fields.contains { $0.localizedCaseInsensitiveContains(needle) }
}

extension String {
    var trimmed: String { trimmingCharacters(in: .whitespacesAndNewlines) }
}

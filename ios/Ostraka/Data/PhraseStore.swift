import Foundation
import Security

protocol PhraseStore {
    /// Nil when nothing is saved. Throws when something is saved but cannot be read.
    func read() throws -> String?
    func write(_ phrase: String) throws
}

/// Keeps the recovery phrase in the Keychain, on this phone only.
struct KeychainPhraseStore: PhraseStore {
    private let item: [CFString: Any] = [
        kSecClass: kSecClassGenericPassword,
        kSecAttrService: "io.github.abhishek764.ostraka",
        kSecAttrAccount: "recovery-phrase",
    ]

    func read() throws -> String? {
        var found: CFTypeRef?
        let query = item.merging([kSecReturnData: true, kSecMatchLimit: kSecMatchLimitOne]) { $1 }
        switch SecItemCopyMatching(query as CFDictionary, &found) {
        case errSecSuccess: return (found as? Data).map { String(decoding: $0, as: UTF8.self) }
        case errSecItemNotFound: return nil
        case let status: throw NSError(domain: NSOSStatusErrorDomain, code: Int(status))
        }
    }

    func write(_ phrase: String) throws {
        let new = item.merging([
            kSecValueData: Data(phrase.utf8),
            kSecAttrAccessible: kSecAttrAccessibleWhenUnlockedThisDeviceOnly,
        ]) { $1 }
        // Adding fails when an item exists, so a saved wallet is never replaced.
        let status = SecItemAdd(new as CFDictionary, nil)
        guard status == errSecSuccess else { throw NSError(domain: NSOSStatusErrorDomain, code: Int(status)) }
    }
}

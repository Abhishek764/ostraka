import BigInt
import Foundation
import Security
import Web3Core

struct Wallet {
    let phrase: String
    let address: String
    private let privateKey: Data

    private static let entropyBytes = 16

    /// Nil when the words are not a valid recovery phrase.
    init?(typed: String) {
        let phrase = typed.lowercased().split(whereSeparator: \.isWhitespace).joined(separator: " ")
        // The first account in MetaMask and most other wallets.
        guard let seed = BIP39.seedFromMmemonics(phrase),
              let key = HDNode(seed: seed)?.derive(path: HDNode.defaultPathMetamask, derivePrivateKey: true)?.privateKey,
              let publicKey = SECP256K1.privateToPublic(privateKey: key),
              let raw = Utilities.publicToAddress(publicKey)?.address,
              let address = checksumAddress(raw)
        else { return nil }
        self.phrase = phrase
        self.address = address
        privateKey = key
    }

    static func create() throws -> Wallet {
        var entropy = Data(count: entropyBytes)
        let status = entropy.withUnsafeMutableBytes { SecRandomCopyBytes(kSecRandomDefault, entropyBytes, $0.baseAddress!) }
        guard status == errSecSuccess,
              let phrase = BIP39.generateMnemonicsFromEntropy(entropy: entropy),
              let wallet = Wallet(typed: phrase)
        else { throw AppError("This phone could not make a wallet. Try again.") }
        return wallet
    }

    /// Names one exact gas price, so a cheap network is never tipped more than it asks.
    func sign(
        nonce: BigUInt, gasPrice: BigUInt, gasLimit: BigUInt, to: String, data: Data, chainID: UInt64
    ) throws -> Data {
        guard let to = EthereumAddress(to) else { throw AbiError(reason: "Not an address") }
        var transaction = CodableTransaction(
            type: .legacy, to: to, nonce: nonce, chainID: BigUInt(chainID), data: data, gasLimit: gasLimit,
            gasPrice: gasPrice
        )
        try transaction.sign(privateKey: privateKey)
        guard let raw = transaction.encode(for: .transaction) else { throw AbiError(reason: "Could not encode") }
        return raw
    }
}

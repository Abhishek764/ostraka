import BigInt
import Foundation

/// Which parts of the app are out of date.
struct News: Equatable {
    let people: Bool
    let chats: Bool
}

private let peopleEvents: Set = [Abi.topic("AccountCreated(address,string)"), Abi.topic("ProfileUpdated(address)")]
private let chatEvents: Set = [Abi.topic("FriendAdded(address,address)"), Abi.topic("MessageSent(address,address)")]

/// Lets one task in at a time, in the order they came.
actor Turnstile {
    private var last: Task<Void, Never>?

    func run<T: Sendable>(_ work: @escaping @Sendable () async throws -> T) async throws -> T {
        let previous = last
        let task = Task {
            await previous?.value
            return try await work()
        }
        last = Task { _ = await task.result }
        return try await task.value
    }
}

/// The Ostraka contract, seen from one wallet.
final class Chain: @unchecked Sendable {
    let account: String

    private let node: Node
    private let contract: String
    private let chainID: UInt64
    private let wallet: Wallet
    private let sending = Turnstile()
    // Only touched inside `sending`, which never runs two sends at once.
    private var nextNonce: BigUInt = 0

    // Keeps one response small enough for a node when many people have pictures.
    private static let profilesPerCall = 25
    private static let receiptChecks = 60
    private static let receiptWait = Duration.milliseconds(1500)

    init(node: Node, contract: String, chainID: UInt64, wallet: Wallet) {
        self.node = node
        self.contract = contract
        self.chainID = chainID
        self.wallet = wallet
        account = wallet.address
    }

    func isDeployed() async throws -> Bool {
        try await node.request("eth_getCode", [contract, "latest"]) as? String != "0x"
    }

    func balance() async throws -> BigUInt { try await quantity("eth_getBalance", account, "latest") }
    func blockNumber() async throws -> BigUInt { try await quantity("eth_blockNumber") }

    func userExists() async throws -> Bool { try await read("checkUserExists(address)", .address(account)).bool(0) }

    func users() async throws -> [Person] {
        try await read("getAllAppUser()").tuples(0) { Person(name: try $0.text(0), address: try $0.address(1)) }
    }

    func friends() async throws -> [Person] {
        try await read("getMyFriendList()").tuples(0) { Person(name: try $0.text(1), address: try $0.address(0)) }
    }

    func messages(with friend: String) async throws -> [Message] {
        try await read("readMessage(address)", .address(friend)).tuples(0) {
            Message(
                sender: try $0.address(0), text: try $0.text(2),
                sentAt: Date(timeIntervalSince1970: TimeInterval(try $0.uint(1)))
            )
        }
    }

    func profiles(of addresses: [String]) async throws -> [String: Profile] {
        var found: [String: Profile] = [:]
        for start in stride(from: 0, to: addresses.count, by: Self.profilesPerCall) {
            let batch = Array(addresses[start..<min(start + Self.profilesPerCall, addresses.count)])
            let profiles = try await read("getProfiles(address[])", .addresses(batch)).tuples(0) {
                Profile(bio: try $0.text(0), avatar: try $0.bytes(1))
            }
            for (address, profile) in zip(batch, profiles) { found[address] = profile }
        }
        return found
    }

    /// What the contract announced between two blocks, both included.
    func news(from: BigUInt, to: BigUInt) async throws -> News {
        let filter = ["address": contract, "fromBlock": from.quantity, "toBlock": to.quantity]
        guard let logs = try await node.request("eth_getLogs", [filter]) as? [[String: Any]] else {
            throw NodeError(message: "The node did not answer with logs")
        }
        let events = logs.map { ($0["topics"] as? [String] ?? []).map { $0.lowercased() } }.filter { !$0.isEmpty }
        let me = account.dropFirst(2).lowercased()
        return News(
            people: events.contains { peopleEvents.contains($0[0]) },
            chats: events.contains { chatEvents.contains($0[0]) && $0.dropFirst().contains { $0.hasSuffix(me) } }
        )
    }

    func createAccount(name: String) async throws { try await write("createAccount(string)", [.text(name)]) }

    func addFriend(address: String, name: String) async throws {
        try await write("addFriend(address,string)", [.address(address), .text(name)])
    }

    /// A nil avatar keeps the stored one, which saves most of the gas.
    func updateProfile(name: String, bio: String, avatar: Data?) async throws {
        try await write(
            "updateProfile(string,string,bool,bytes)",
            [.text(name), .text(bio), .bool(avatar != nil), .bytes(avatar ?? Data())]
        )
    }

    func sendMessage(to friend: String, _ text: String, onSent: () async -> Void) async throws {
        try await write("sendMessage(address,string)", [.address(friend), .text(text)], onSent: onSent)
    }

    private func read(_ signature: String, _ args: Arg...) async throws -> AbiReader {
        let call = transaction(try Abi.encodeCall(signature, args))
        guard let text = try await node.request("eth_call", [call, "latest"]) as? String, let data = Data(hex: text)
        else { throw NodeError(message: "The node did not answer with data") }
        return AbiReader(data)
    }

    /// Returns once the transaction is in a block.
    private func write(_ signature: String, _ args: [Arg], onSent: () async -> Void = {}) async throws {
        let data = try Abi.encodeCall(signature, args)
        // One at a time, so two messages never get the same nonce.
        let hash = try await sending.run { try await self.broadcast(data) }
        await onSent()
        try await waitForBlock(hash)
    }

    private func broadcast(_ data: Data) async throws -> String {
        let gas = try await quantity("eth_estimateGas", transaction(data))
        let gasPrice = try await quantity("eth_gasPrice")
        // A public node can lag behind what this wallet just sent.
        let nonce = max(try await quantity("eth_getTransactionCount", account, "pending"), nextNonce)
        let signed = try wallet.sign(
            nonce: nonce, gasPrice: withHeadroom(gasPrice), gasLimit: withHeadroom(gas), to: contract, data: data,
            chainID: chainID
        )
        do {
            let hash = try await node.request("eth_sendRawTransaction", [signed.hex]) as? String
            nextNonce = nonce + 1
            guard let hash else { throw UnconfirmedError() }
            return hash
        } catch is URLError {
            throw UnconfirmedError()
        }
    }

    private func waitForBlock(_ hash: String) async throws {
        for _ in 0..<Self.receiptChecks {
            do {
                if let receipt = try await node.request("eth_getTransactionReceipt", [hash]) as? [String: Any] {
                    guard receipt["status"] as? String == "0x1" else {
                        throw NodeError(message: "The contract refused the transaction")
                    }
                    return
                }
            } catch is URLError {
                // The connection may come back before the checks run out.
            }
            try await Task.sleep(for: Self.receiptWait)
        }
        throw UnconfirmedError()
    }

    private func transaction(_ data: Data) -> [String: String] {
        ["from": account, "to": contract, "data": data.hex]
    }

    private func quantity(_ method: String, _ params: Any...) async throws -> BigUInt {
        try BigUInt(quantity: try await node.request(method, params))
    }

    // Both can rise a little before the transaction reaches a block.
    private func withHeadroom(_ value: BigUInt) -> BigUInt { value * 5 / 4 }
}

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
    // The longest message is 3,000 bytes, so a page stays well inside what a node agrees to read.
    private static let messagesPerCall = 50
    private static let peoplePerCall = 200
    private static let receiptChecks = 60
    private let receiptWait: Duration
    // A public address is many machines, and some lag. Looking back a little finds what one of them missed.
    private static let blocksLookedBack: BigUInt = 5

    init(
        node: Node, contract: String, chainID: UInt64, wallet: Wallet, receiptWait: Duration = .milliseconds(1500)
    ) {
        self.node = node
        self.receiptWait = receiptWait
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

    func userExists() async throws -> Bool { try await read("checkUserExists(address)", [.address(account)]).bool(0) }

    func users() async throws -> [Person] {
        try await pages("getUsers(uint256,uint256)", size: Self.peoplePerCall) {
            Person(name: try $0.text(0), address: try $0.address(1))
        }
    }

    func friends() async throws -> [Person] {
        try await pages("getFriends(uint256,uint256)", size: Self.peoplePerCall) {
            Person(name: try $0.text(1), address: try $0.address(0))
        }
    }

    func messages(with friend: String) async throws -> [Message] {
        try await pages("readMessages(address,uint256,uint256)", size: Self.messagesPerCall, .address(friend)) {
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
            let profiles = try await read("getProfiles(address[])", [.addresses(batch)]).tuples(0) {
                Profile(bio: try $0.text(0), avatar: try $0.bytes(1))
            }
            for (address, profile) in zip(batch, profiles) { found[address] = profile }
        }
        return found
    }

    /// What the contract announced after the last block seen, up to the newest one.
    func news(after lastSeen: BigUInt, upTo newest: BigUInt) async throws -> News {
        let next = lastSeen + 1
        let from = next > Self.blocksLookedBack ? next - Self.blocksLookedBack : 0
        let filter = ["address": contract, "fromBlock": from.quantity, "toBlock": newest.quantity]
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

    /// Reads a list that only ever grows, one page at a time. A page that is not full is the last one.
    private func pages<T>(
        _ signature: String, size: Int, _ args: Arg..., item: (AbiReader) throws -> T
    ) async throws -> [T] {
        var items: [T] = []
        while true {
            let page = try await read(signature, args + [.number(items.count), .number(size)]).tuples(0, item)
            items += page
            if page.count < size { return items }
        }
    }

    private func read(_ signature: String, _ args: [Arg]) async throws -> AbiReader {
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
        let answer: Any?
        do {
            answer = try await node.request("eth_sendRawTransaction", [signed.hex])
        } catch let refusal as NodeError {
            throw refusal
        } catch {
            // No connection or a garbled answer. The transaction may still have arrived.
            throw UnconfirmedError()
        }
        guard let hash = answer as? String else { throw UnconfirmedError() }
        nextNonce = nonce + 1
        return hash
    }

    private func waitForBlock(_ hash: String) async throws {
        for _ in 0..<Self.receiptChecks {
            // It is already sent, so a failed look says nothing about it. Look again.
            let answer = try? await node.request("eth_getTransactionReceipt", [hash])
            if let receipt = answer as? [String: Any] {
                guard receipt["status"] as? String == "0x1" else {
                    throw NodeError(message: "The contract refused the transaction")
                }
                return
            }
            try await Task.sleep(for: receiptWait)
        }
        // It may be lost for good. Counting on from it would block every later transaction.
        try await sending.run { self.nextNonce = 0 }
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

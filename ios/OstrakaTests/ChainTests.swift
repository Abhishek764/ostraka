import BigInt
import Web3Core
import XCTest
@testable import Ostraka

/// Test vectors that ethers, the website's library, made from the contract's ABI.
private let vectors: [String: Any] = {
    let url = Bundle(for: ChainTests.self).url(forResource: "mobile", withExtension: "json")!
    return try! JSONSerialization.jsonObject(with: Data(contentsOf: url)) as! [String: Any]
}()

private func vector(_ group: String, _ name: String) -> String { (vectors[group] as! [String: Any])[name] as! String }
private let wallet = Wallet(typed: vector("wallet", "phrase"))!
private let friend = vectors["friend"] as! String
private let contract = vectors["contract"] as! String
private let longText = vectors["longText"] as! String

/// Answers like a node whose count of pending transactions lags behind.
private final class FakeNode: Node, @unchecked Sendable {
    private let answers: [String: Any]
    private let lock = NSLock()
    private(set) var calls: [String] = []
    private(set) var sent: [String] = []
    private(set) var searchedFrom: [String] = []
    var failure: Error?
    /// What the next looks for a receipt meet, before the normal answer.
    var failedLooks = 0
    var isLosingTransactions = false

    /// Answers to the first calls to the contract, before the normal one.
    var firstPages: [String] = []

    init(_ answers: [String: Any] = [:]) { self.answers = answers }

    func request(_ method: String, _ params: [Any]) async throws -> Any? {
        try lock.withLock {
            if let data = (params.first as? [String: String])?["data"] { calls.append(data) }
            if method == "eth_sendRawTransaction" {
                if let failure { throw failure }
                sent.append(params[0] as! String)
                return "0xabc"
            }
            if let from = (params.first as? [String: String])?["fromBlock"] { searchedFrom.append(from) }
            if method == "eth_getTransactionReceipt" {
                if isLosingTransactions { return nil }
                if failedLooks > 0 {
                    failedLooks -= 1
                    throw NodeError(message: "over rate limit")
                }
            }
            if method == "eth_call", !firstPages.isEmpty { return firstPages.removeFirst() }
            if let answer = answers[method] { return answer }
            switch method {
            case "eth_getTransactionCount": return "0x5"
            case "eth_getTransactionReceipt": return ["status": "0x1"]
            default: return "0x64"
            }
        }
    }

    var nonces: [Int] {
        sent.map { Int(CodableTransaction(rawValue: Data(hex: $0)! as Data)!.nonce) }
    }
}

private func chain(_ node: Node) -> Chain {
    Chain(node: node, contract: contract, chainID: 84532, wallet: wallet, receiptWait: .milliseconds(1))
}
private func reading(_ result: String) -> FakeNode { FakeNode(["eth_call": vector("results", result)]) }

private func failure(of work: () async throws -> Void) async -> Error? {
    do {
        try await work()
        return nil
    } catch { return error }
}

final class ChainTests: XCTestCase {
    func testDerivesTheSameAccountAsOtherWallets() {
        XCTAssertEqual(wallet.address, vector("wallet", "address"))
    }

    func testRestoresAPhraseTypedWithStraySpacesAndCapitals() {
        let typed = "  " + vector("wallet", "phrase").replacingOccurrences(of: "junk", with: "  Junk") + "\n"
        XCTAssertEqual(Wallet(typed: typed)?.address, wallet.address)
        XCTAssertEqual(Wallet(typed: typed)?.phrase, vector("wallet", "phrase"))
    }

    func testRefusesWordsThatAreNotARecoveryPhrase() {
        XCTAssertNil(Wallet(typed: "not a real phrase"))
        XCTAssertNil(Wallet(typed: ""))
        XCTAssertNil(Wallet(typed: vector("wallet", "phrase").replacingOccurrences(of: "junk", with: "test")))
    }

    func testMakesADifferentWalletEachTime() throws {
        let made = try Wallet.create()
        XCTAssertEqual(made.phrase.split(separator: " ").count, 12)
        XCTAssertNotEqual(made.address, try Wallet.create().address)
        XCTAssertEqual(Wallet(typed: made.phrase)?.address, made.address)
    }

    func testSignsExactlyWhatEthersSigns() throws {
        let expected = vectors["transaction"] as! [String: Any]
        let signed = try wallet.sign(
            nonce: BigUInt(expected["nonce"] as! Int), gasPrice: BigUInt(expected["gasPrice"] as! Int),
            gasLimit: BigUInt(expected["gasLimit"] as! Int), to: expected["to"] as! String,
            data: Data(hex: expected["data"] as! String)! as Data, chainID: UInt64(expected["chainId"] as! Int)
        )
        XCTAssertEqual(signed.hex, expected["raw"] as? String)
    }

    func testEncodesEveryCallTheWayTheContractExpects() async throws {
        let users = reading("users"), profiles = reading("profiles"), node = reading("noFriends")
        _ = try await chain(users).users()
        _ = try await chain(profiles).profiles(of: [wallet.address, friend])
        _ = try await chain(node).friends()
        _ = try await chain(node).messages(with: friend)
        try await chain(node).createAccount(name: "Ada")
        try await chain(node).addFriend(address: friend, name: "Bo")
        try await chain(node).sendMessage(to: friend, longText) {}
        try await chain(node).updateProfile(name: "Ada", bio: "I throw pots.", avatar: Data([3]))

        XCTAssertEqual(users.calls, [vector("calls", "getUsers")])
        XCTAssertEqual(profiles.calls, [vector("calls", "getProfiles")])
        XCTAssertEqual(
            node.calls,
            ["getFriends", "readMessages", "createAccount", "addFriend", "sendMessage", "updateProfile"]
                .map { vector("calls", $0) }
        )
    }

    func testReadsWhatTheContractReturns() async throws {
        let ada = Person(name: "Ada", address: wallet.address), bo = Person(name: "Bo", address: friend)
        let exists = try await chain(reading("userExists")).userExists()
        XCTAssertTrue(exists)
        let users = try await chain(reading("users")).users()
        XCTAssertEqual(users, [ada, bo])
        let friends = try await chain(reading("friends")).friends()
        XCTAssertEqual(friends, [bo])
        let nobody = try await chain(reading("noFriends")).friends()
        XCTAssertEqual(nobody, [])
        let messages = try await chain(reading("messages")).messages(with: friend)
        XCTAssertEqual(messages, [
            Message(sender: wallet.address, text: longText, sentAt: Date(timeIntervalSince1970: 1_766_990_000)),
            Message(sender: friend, text: "", sentAt: Date(timeIntervalSince1970: 1_766_990_060)),
        ])
        let profiles = try await chain(reading("profiles")).profiles(of: [wallet.address, friend])
        XCTAssertEqual(profiles[wallet.address]?.bio, "I throw pots.")
        XCTAssertEqual(profiles[wallet.address]?.avatar, Data([3]))
        XCTAssertEqual(profiles[friend]?.avatar, Data())
    }

    func testAsksForTheNextPageWhilePagesAreFull() async throws {
        let node = reading("users")
        node.firstPages = [vector("results", "fullPageOfUsers")]
        let users = try await chain(node).users()
        XCTAssertEqual(users.count, 202)
        XCTAssertEqual(node.calls.count, 2)
    }

    func testRejectsAnAnswerThatIsCutShort() async {
        let short = FakeNode(["eth_call": String(vector("results", "messages").dropLast(128))])
        let error = await failure { _ = try await chain(short).messages(with: friend) }
        XCTAssertTrue(error is AbiError)
    }

    func testSignsMessagesSentAtTheSameMomentWithDifferentNonces() async throws {
        let node = FakeNode(), chain = chain(node)
        try await withThrowingTaskGroup(of: Void.self) { group in
            for _ in 0..<3 { group.addTask { try await chain.sendMessage(to: friend, "hi") {} } }
            try await group.waitForAll()
        }
        XCTAssertEqual(node.nonces, [5, 6, 7])
    }

    func testReusesTheNonceAfterTheNodeRefusesATransaction() async throws {
        let node = FakeNode(), chain = chain(node)
        node.failure = NodeError(message: "insufficient funds for gas * price + value")
        let refused = await failure { try await chain.sendMessage(to: friend, "hi") {} }
        XCTAssertTrue(describe(try XCTUnwrap(refused), fallback: "x").contains("enough ETH"))
        node.failure = nil
        try await chain.sendMessage(to: friend, "hi") {}
        XCTAssertEqual(node.nonces, [5])
    }

    func testDoesNotClaimAMessageFailedWhenTheConnectionDroppedWhileSending() async {
        let node = FakeNode()
        node.failure = URLError(.timedOut)
        let error = await failure { try await chain(node).sendMessage(to: friend, "hi") {} }
        XCTAssertTrue(error is UnconfirmedError)
    }

    func testDoesNotClaimAMessageFailedWhenTheAnswerToSendingWasGarbled() async {
        let node = FakeNode()
        node.failure = CocoaError(.propertyListReadCorrupt)
        let error = await failure { try await chain(node).sendMessage(to: friend, "hi") {} }
        XCTAssertTrue(error is UnconfirmedError)
    }

    func testKeepsWaitingForABlockWhenTheNodeRefusesOneLook() async throws {
        let node = FakeNode()
        node.failedLooks = 1
        try await chain(node).sendMessage(to: friend, "hi") {}
        XCTAssertEqual(node.failedLooks, 0)
    }

    func testTrustsTheNodesNonceAgainAfterATransactionGotLost() async throws {
        let node = FakeNode(), chain = chain(node)
        node.isLosingTransactions = true
        let error = await failure { try await chain.sendMessage(to: friend, "hi") {} }
        XCTAssertTrue(error is UnconfirmedError)
        node.isLosingTransactions = false
        try await chain.sendMessage(to: friend, "hi") {}
        XCTAssertEqual(node.nonces, [5, 5])
    }

    func testLooksBackAFewBlocksForNewsASlowNodeMissed() async throws {
        let node = FakeNode(["eth_getLogs": [[String: Any]]()])
        _ = try await chain(node).news(after: 100, upTo: 101)
        _ = try await chain(node).news(after: 2, upTo: 3)
        XCTAssertEqual(node.searchedFrom, ["0x60", "0x0"])
    }

    func testReportsATransactionTheContractRefused() async {
        let node = FakeNode(["eth_getTransactionReceipt": ["status": "0x0"]])
        let error = await failure { try await chain(node).createAccount(name: "Ada") }
        XCTAssertTrue(error is NodeError)
    }

    func testTellsNewsAboutPeopleFromNewsAboutMyChats() async throws {
        func topic(_ address: String) -> String { "0x" + String(repeating: "0", count: 24) + address.dropFirst(2).lowercased() }
        func news(_ event: String, _ parties: String...) async throws -> News {
            let log = ["topics": [vector("topics", event)] + parties.map(topic)]
            return try await chain(FakeNode(["eth_getLogs": [log]])).news(after: 1, upTo: 2)
        }
        let created = try await news("AccountCreated", friend)
        XCTAssertEqual(created, News(people: true, chats: false))
        let updated = try await news("ProfileUpdated", wallet.address)
        XCTAssertEqual(updated, News(people: true, chats: false))
        let received = try await news("MessageSent", friend, wallet.address)
        XCTAssertEqual(received, News(people: false, chats: true))
        let added = try await news("FriendAdded", wallet.address, friend)
        XCTAssertEqual(added, News(people: false, chats: true))
        let unrelated = try await news("MessageSent", friend, contract)
        XCTAssertEqual(unrelated, News(people: false, chats: false))
    }

    func testKnowsWhenTheContractIsMissing() async throws {
        let missing = try await chain(FakeNode(["eth_getCode": "0x"])).isDeployed()
        XCTAssertFalse(missing)
        let present = try await chain(FakeNode(["eth_getCode": "0x6080"])).isDeployed()
        XCTAssertTrue(present)
    }

    func testCountsMessagesSinceYourLastVisitOrReply() {
        func said(_ senders: String...) -> [Message] { senders.map { Message(sender: $0, text: "hi", sentAt: .now) } }
        let me = wallet.address
        XCTAssertEqual(countUnread(said(me, friend, friend), from: friend, readCount: 0), 2)
        XCTAssertEqual(countUnread(said(me, friend, friend), from: friend, readCount: 2), 1)
        XCTAssertEqual(countUnread(said(friend, me), from: friend, readCount: 0), 0)
        XCTAssertEqual(countUnread(said(friend), from: friend, readCount: 9), 1)
        XCTAssertEqual(countUnread([], from: friend, readCount: 0), 0)
    }
}

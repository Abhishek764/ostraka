import BigInt
import Foundation
import Observation
import os

/// Every screen the app can be on. Exactly one holds at a time.
enum Screen {
    case starting, noWallet, walletLocked, noContract, needsAccount, offline, ready
}

@MainActor
@Observable
final class ChatStore {
    private(set) var screen = Screen.starting
    private(set) var account = ""
    private(set) var balance: BigUInt?
    private(set) var users: [Person] = []
    private(set) var friends: [Person] = []
    private(set) var profiles: [String: Profile] = [:]
    private(set) var conversations: [String: [Message]] = [:]
    private(set) var outbox: [String: [Outgoing]] = [:]
    private(set) var readCounts: [String: Int] = [:]
    /// The last look for news did not get through.
    private(set) var isStale = false

    private let config: Config
    private let phrases: PhraseStore
    private let log = Logger(subsystem: "io.github.abhishek764.ostraka", category: "chat")
    private var wallet: Wallet?
    private var chain: Chain?
    private var lastBlock: BigUInt = 0
    private var nextMessageID = 0

    private static let pollInterval = Duration.seconds(3)
    // Public nodes refuse to search longer stretches. Past this, reading everything again is cheaper.
    private static let maxBlocksSearched: BigUInt = 500

    init(config: Config = .current, phrases: PhraseStore = KeychainPhraseStore()) {
        self.config = config
        self.phrases = phrases
    }

    var myName: String { name(of: account) ?? "" }
    var recoveryPhrase: String { wallet?.phrase ?? "" }

    func name(of address: String) -> String? { users.first { $0.address == address }?.name }

    func unread(_ friend: String) -> Int {
        countUnread(conversations[friend] ?? [], from: friend, readCount: readCounts[friend] ?? 0)
    }

    /// Works out which screen the saved wallet leads to.
    func open() async {
        screen = .starting
        do {
            if let phrase = try phrases.read() {
                wallet = await Task.detached { Wallet(typed: phrase) }.value
                guard wallet != nil else { throw AppError("The saved phrase is damaged") }
            }
        } catch {
            log.error("Could not read the wallet: \(error.localizedDescription)")
            screen = .walletLocked
            return
        }
        await connect()
    }

    func createWallet() async throws {
        try await keep(try await Task.detached { try Wallet.create() }.value)
    }

    func restoreWallet(_ phrase: String) async throws {
        guard let wallet = await Task.detached(operation: { Wallet(typed: phrase) }).value else {
            throw AppError("Those words are not a recovery phrase. Check each word and their order.")
        }
        try await keep(wallet)
    }

    private func keep(_ made: Wallet) async throws {
        do {
            try phrases.write(made.phrase)
        } catch {
            log.error("Could not save the wallet: \(error.localizedDescription)")
            throw AppError("This phone could not save the wallet. Try again.")
        }
        wallet = made
        await connect()
    }

    private func connect() async {
        guard let wallet else {
            screen = .noWallet
            return
        }
        let chain = Chain(
            node: HTTPNode(url: config.rpcURL), contract: config.contract, chainID: config.chainID, wallet: wallet
        )
        self.chain = chain
        account = chain.account
        do {
            if try await !chain.isDeployed() {
                screen = .noContract
            } else if try await !chain.userExists() {
                // Known before the screen shows, so it never starts on the wrong step.
                balance = try await chain.balance()
                screen = .needsAccount
            } else {
                try await loadEverything(chain)
                screen = .ready
            }
        } catch {
            log.warning("Could not connect: \(error.localizedDescription)")
            screen = .offline
        }
    }

    /// Keeps the open screen up to date. Runs until the caller cancels it.
    func watch() async {
        while !Task.isCancelled {
            if let chain {
                do {
                    if screen == .needsAccount { balance = try await chain.balance() }
                    if screen == .ready { try await catchUp(chain) }
                    isStale = false
                } catch {
                    if Task.isCancelled { return }
                    log.warning("Could not look for news: \(error.localizedDescription)")
                    isStale = true
                }
            }
            try? await Task.sleep(for: Self.pollInterval)
        }
    }

    private func catchUp(_ chain: Chain) async throws {
        let newest = try await chain.blockNumber()
        guard newest > lastBlock else { return }
        if newest - lastBlock > Self.maxBlocksSearched { return try await loadEverything(chain) }
        let news = try await chain.news(after: lastBlock, upTo: newest)
        if news.people { try await loadPeople(chain) }
        if news.chats { try await loadChats(chain) }
        lastBlock = newest
    }

    private func loadEverything(_ chain: Chain) async throws {
        // Taken first, so anything that happens during the load is still found later.
        let newest = try await chain.blockNumber()
        async let people: Void = loadPeople(chain)
        async let chats: Void = loadChats(chain)
        _ = try await (people, chats)
        lastBlock = newest
    }

    private func loadPeople(_ chain: Chain) async throws {
        let users = try await chain.users()
        profiles = try await chain.profiles(of: users.map(\.address))
        self.users = users
    }

    private func loadChats(_ chain: Chain) async throws {
        let friends = try await chain.friends()
        let loaded = try await withThrowingTaskGroup(of: (String, [Message]).self) { group in
            for friend in friends {
                group.addTask { (friend.address, try await chain.messages(with: friend.address)) }
            }
            return try await group.reduce(into: [:]) { $0[$1.0] = $1.1 }
        }
        for (friend, messages) in loaded {
            // Messages are only ever appended, so a shorter list is a late answer.
            if messages.count >= conversations[friend]?.count ?? 0 { conversations[friend] = messages }
            if readCounts[friend] == nil { readCounts[friend] = UserDefaults.standard.integer(forKey: readKey(friend)) }
        }
        self.friends = friends
    }

    func createAccount(name: String) async throws {
        try await perform("The account was not created. Try again.") { try await $0.createAccount(name: name) }
        await connect()
    }

    func addFriend(address: String, name: String) async throws {
        try await perform("The friend was not added. Try again.") {
            try await $0.addFriend(address: address, name: name)
        }
        await refresh(loadChats)
    }

    func saveProfile(name: String, bio: String, avatar: Data?) async throws {
        try await perform("The profile was not saved. Try again.") {
            try await $0.updateProfile(name: name, bio: bio, avatar: avatar)
        }
        await refresh(loadPeople)
    }

    /// Runs a transaction, and turns a failure into words a person can act on.
    private func perform(_ failure: String, _ action: (Chain) async throws -> Void) async throws {
        guard let chain else { throw AppError(failure) }
        do {
            try await action(chain)
        } catch {
            log.warning("\(failure) \(String(describing: error))")
            throw AppError(describe(error, fallback: failure))
        }
    }

    /// The change is already on the chain, so a failed reload only means the next look picks it up.
    private func refresh(_ load: (Chain) async throws -> Void) async {
        guard let chain else { return }
        do {
            try await load(chain)
        } catch {
            log.warning("Could not refresh: \(error.localizedDescription)")
            isStale = true
        }
    }

    func send(_ text: String, to friend: String) {
        let message = Outgoing(id: nextMessageID, text: text, stage: .signing)
        nextMessageID += 1
        outbox[friend, default: []].append(message)
        Task { await deliver(message, to: friend) }
    }

    func retry(_ message: Outgoing, to friend: String) {
        // A second quick tap would send it twice, for good.
        guard case .failed = outbox[friend]?.first(where: { $0.id == message.id })?.stage else { return }
        setStage(.signing, of: message, to: friend)
        Task { await deliver(message, to: friend) }
    }

    func discard(_ message: Outgoing, to friend: String) {
        outbox[friend]?.removeAll { $0.id == message.id }
    }

    private func deliver(_ message: Outgoing, to friend: String) async {
        do {
            try await perform("This message was not sent.") { chain in
                try await chain.sendMessage(to: friend, message.text) { setStage(.mining, of: message, to: friend) }
            }
        } catch {
            setStage(.failed(error.localizedDescription), of: message, to: friend)
            return
        }
        await refresh(loadChats)
        discard(message, to: friend)
    }

    private func setStage(_ stage: Stage, of message: Outgoing, to friend: String) {
        guard let index = outbox[friend]?.firstIndex(where: { $0.id == message.id }) else { return }
        outbox[friend]?[index].stage = stage
    }

    func markRead(_ friend: String) {
        let count = conversations[friend]?.count ?? 0
        guard readCounts[friend] != count else { return }
        readCounts[friend] = count
        UserDefaults.standard.set(count, forKey: readKey(friend))
    }

    private func readKey(_ friend: String) -> String {
        ["read", String(config.chainID), config.contract, account, friend].joined(separator: ":")
    }
}

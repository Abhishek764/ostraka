package io.github.abhishek764.ostraka

import android.app.Application
import android.content.Context
import android.util.Log
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import io.github.abhishek764.ostraka.data.Chain
import io.github.abhishek764.ostraka.data.KeystorePhraseStore
import io.github.abhishek764.ostraka.data.Message
import io.github.abhishek764.ostraka.data.Outgoing
import io.github.abhishek764.ostraka.data.Person
import io.github.abhishek764.ostraka.data.Profile
import io.github.abhishek764.ostraka.data.Stage
import io.github.abhishek764.ostraka.data.countUnread
import io.github.abhishek764.ostraka.data.describe
import io.github.abhishek764.ostraka.eth.HttpNode
import io.github.abhishek764.ostraka.eth.Wallet
import java.math.BigInteger
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

private const val TAG = "Ostraka"
private const val POLL_MS = 3_000L
// Public nodes refuse to search longer stretches. Past this, reading everything again is cheaper.
private val MAX_BLOCKS_SEARCHED = 500.toBigInteger()

/** Every screen the app can be on. Exactly one holds at a time. */
enum class Screen { STARTING, NO_WALLET, WALLET_LOCKED, NO_CONTRACT, NEEDS_ACCOUNT, OFFLINE, READY }

data class ChatState(
    val screen: Screen = Screen.STARTING,
    val account: String = "",
    val balance: BigInteger? = null,
    val users: List<Person> = emptyList(),
    val friends: List<Person> = emptyList(),
    val profiles: Map<String, Profile> = emptyMap(),
    val conversations: Map<String, List<Message>> = emptyMap(),
    val outbox: Map<String, List<Outgoing>> = emptyMap(),
    val readCounts: Map<String, Int> = emptyMap(),
    /** The last look for news did not get through. */
    val isStale: Boolean = false,
) {
    val myName get() = users.firstOrNull { it.address == account }?.name.orEmpty()

    fun unread(friend: String) =
        countUnread(conversations[friend].orEmpty(), friend, readCounts[friend] ?: 0)
}

class ChatViewModel(application: Application) : AndroidViewModel(application) {
    private val phrases = KeystorePhraseStore(application)
    private val reads = application.getSharedPreferences(
        "read:${BuildConfig.CHAIN_ID}:${BuildConfig.CONTRACT}", Context.MODE_PRIVATE,
    )
    private val current = MutableStateFlow(ChatState())
    val state = current.asStateFlow()

    private var wallet: Wallet? = null
    private var chain: Chain? = null
    private var lastBlock = BigInteger.ZERO
    private var nextMessageId = 0L

    init {
        open()
    }

    /** Works out which screen the saved wallet leads to. */
    fun open() {
        viewModelScope.launch {
            current.value = ChatState()
            try {
                wallet = withContext(Dispatchers.Default) {
                    phrases.read()?.let { checkNotNull(Wallet.restore(it)) { "The saved phrase is damaged" } }
                }
            } catch (error: Exception) {
                Log.e(TAG, "Could not read the wallet", error)
                current.value = ChatState(Screen.WALLET_LOCKED)
                return@launch
            }
            connect()
        }
    }

    /** Finishes the work even when the screen that asked for it goes away, as when the phone turns. */
    private suspend fun outlive(work: suspend () -> Unit) = viewModelScope.async { work() }.await()

    suspend fun createWallet() = outlive { keep(withContext(Dispatchers.Default) { Wallet.create() }) }

    suspend fun restoreWallet(phrase: String) = outlive {
        keep(
            withContext(Dispatchers.Default) { Wallet.restore(phrase) }
                ?: throw Exception("Those words are not a recovery phrase. Check each word and their order.")
        )
    }

    private suspend fun keep(made: Wallet) {
        withContext(Dispatchers.IO) {
            // Losing a wallet cannot be undone, so nothing ever replaces a saved one.
            check(phrases.read() == null) { "This phone already has a wallet." }
            phrases.write(made.phrase)
        }
        wallet = made
        connect()
    }

    fun recoveryPhrase() = wallet?.phrase.orEmpty()

    private suspend fun connect() {
        val opened = wallet ?: return current.update { it.copy(screen = Screen.NO_WALLET) }
        val chain = Chain(HttpNode(BuildConfig.RPC_URL), BuildConfig.CONTRACT, BuildConfig.CHAIN_ID, opened)
        this.chain = chain
        current.update { it.copy(account = chain.account) }
        try {
            val screen = when {
                !chain.isDeployed() -> Screen.NO_CONTRACT
                !chain.userExists() -> Screen.NEEDS_ACCOUNT
                else -> Screen.READY
            }
            if (screen == Screen.READY) loadEverything(chain)
            // Known before the screen shows, so it never starts on the wrong step.
            val balance = if (screen == Screen.NEEDS_ACCOUNT) chain.balance() else null
            current.update { it.copy(screen = screen, balance = balance) }
        } catch (error: CancellationException) {
            throw error
        } catch (error: Exception) {
            Log.w(TAG, "Could not connect", error)
            current.update { it.copy(screen = Screen.OFFLINE) }
        }
    }

    /** Keeps the open screen up to date. Runs until the caller cancels it. */
    suspend fun watch() {
        while (true) {
            val chain = chain
            try {
                when (current.value.screen) {
                    Screen.NEEDS_ACCOUNT -> chain?.balance()?.let { found -> current.update { it.copy(balance = found) } }
                    Screen.READY -> chain?.let { catchUp(it) }
                    else -> Unit
                }
                current.update { it.copy(isStale = false) }
            } catch (error: CancellationException) {
                throw error
            } catch (error: Exception) {
                Log.w(TAG, "Could not look for news", error)
                current.update { it.copy(isStale = true) }
            }
            delay(POLL_MS)
        }
    }

    private suspend fun catchUp(chain: Chain) {
        val newest = chain.blockNumber()
        if (newest <= lastBlock) return
        if (newest - lastBlock > MAX_BLOCKS_SEARCHED) return loadEverything(chain)
        val news = chain.news(lastBlock, newest)
        if (news.people) loadPeople(chain)
        if (news.chats) loadChats(chain)
        lastBlock = newest
    }

    private suspend fun loadEverything(chain: Chain) {
        // Taken first, so anything that happens during the load is still found later.
        val newest = chain.blockNumber()
        coroutineScope {
            launch { loadPeople(chain) }
            launch { loadChats(chain) }
        }
        lastBlock = newest
    }

    private suspend fun loadPeople(chain: Chain) = withContext(Dispatchers.Default) {
        val users = chain.users()
        val profiles = chain.profiles(users.map { it.address })
        current.update { it.copy(users = users, profiles = profiles) }
    }

    private suspend fun loadChats(chain: Chain) = withContext(Dispatchers.Default) {
        val friends = chain.friends()
        val loaded = coroutineScope {
            friends.map { async { it.address to chain.messages(it.address) } }.awaitAll()
        }.toMap()
        val readCounts = friends.associate { it.address to reads.getInt("${chain.account}:${it.address}", 0) }
        current.update { state ->
            // Messages are only ever appended, so a shorter list is a late answer.
            val conversations = loaded.mapValues { (friend, messages) ->
                state.conversations[friend]?.takeIf { it.size > messages.size } ?: messages
            }
            state.copy(friends = friends, conversations = conversations, readCounts = readCounts + state.readCounts)
        }
    }

    suspend fun createAccount(name: String) = outlive {
        perform("The account was not created. Try again.") { createAccount(name) }
        connect()
    }

    suspend fun addFriend(address: String, name: String) = outlive {
        perform("The friend was not added. Try again.") { addFriend(address, name) }
        refresh { loadChats(it) }
    }

    suspend fun saveProfile(name: String, bio: String, avatar: ByteArray?) = outlive {
        perform("The profile was not saved. Try again.") { updateProfile(name, bio, avatar) }
        refresh { loadPeople(it) }
    }

    /** Runs a transaction, and turns a failure into words a person can act on. */
    private suspend fun perform(failure: String, action: suspend Chain.() -> Unit) = withContext(Dispatchers.Default) {
        try {
            checkNotNull(chain).action()
        } catch (error: CancellationException) {
            throw error
        } catch (error: Exception) {
            Log.w(TAG, failure, error)
            throw Exception(describe(error, failure), error)
        }
    }

    /** The change is already on the chain, so a failed reload only means the next look picks it up. */
    private suspend fun refresh(load: suspend (Chain) -> Unit) {
        try {
            chain?.let { load(it) }
        } catch (error: CancellationException) {
            throw error
        } catch (error: Exception) {
            Log.w(TAG, "Could not refresh", error)
            current.update { it.copy(isStale = true) }
        }
    }

    fun send(friend: String, text: String) {
        val message = Outgoing(nextMessageId++, text, Stage.SIGNING)
        updateOutbox(friend) { it + message }
        deliver(friend, message)
    }

    fun retry(friend: String, message: Outgoing) {
        // A second quick tap would send it twice, for good.
        val stored = current.value.outbox[friend]?.firstOrNull { it.id == message.id }
        if (stored?.stage != Stage.FAILED) return
        replace(friend, message.copy(stage = Stage.SIGNING, error = ""))
        deliver(friend, message)
    }

    fun discard(friend: String, message: Outgoing) =
        updateOutbox(friend) { list -> list.filterNot { it.id == message.id } }

    private fun deliver(friend: String, message: Outgoing) {
        viewModelScope.launch {
            try {
                perform("This message was not sent.") {
                    sendMessage(friend, message.text) { replace(friend, message.copy(stage = Stage.MINING)) }
                }
            } catch (error: CancellationException) {
                throw error
            } catch (error: Exception) {
                replace(friend, message.copy(stage = Stage.FAILED, error = error.message.orEmpty()))
                return@launch
            }
            refresh { loadChats(it) }
            discard(friend, message)
        }
    }

    private fun replace(friend: String, message: Outgoing) =
        updateOutbox(friend) { list -> list.map { if (it.id == message.id) message else it } }

    private fun updateOutbox(friend: String, change: (List<Outgoing>) -> List<Outgoing>) =
        current.update { it.copy(outbox = it.outbox + (friend to change(it.outbox[friend].orEmpty()))) }

    fun markRead(friend: String, count: Int) {
        if (current.value.readCounts[friend] == count) return
        reads.edit().putInt("${current.value.account}:$friend", count).apply()
        current.update { it.copy(readCounts = it.readCounts + (friend to count)) }
    }
}

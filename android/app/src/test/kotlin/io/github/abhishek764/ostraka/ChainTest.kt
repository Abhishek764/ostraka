package io.github.abhishek764.ostraka

import io.github.abhishek764.ostraka.data.Chain
import io.github.abhishek764.ostraka.data.Message
import io.github.abhishek764.ostraka.data.News
import io.github.abhishek764.ostraka.data.Person
import io.github.abhishek764.ostraka.data.UnconfirmedException
import io.github.abhishek764.ostraka.data.countUnread
import io.github.abhishek764.ostraka.data.describe
import io.github.abhishek764.ostraka.eth.Node
import io.github.abhishek764.ostraka.eth.NodeException
import io.github.abhishek764.ostraka.eth.Wallet
import io.github.abhishek764.ostraka.eth.hexToBytes
import io.github.abhishek764.ostraka.eth.toHex
import java.io.IOException
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.test.runTest
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import org.web3j.crypto.TransactionDecoder

/** Test vectors that ethers, the website's library, made from the contract's ABI. */
private val vectors = JSONObject(Vectors::class.java.getResource("/mobile.json")!!.readText())
private object Vectors

private fun vector(group: String, name: String) = vectors.getJSONObject(group).getString(name)
private val wallet = Wallet.restore(vector("wallet", "phrase"))!!
private val friend = vectors.getString("friend")
private val contract = vectors.getString("contract")
private val longText = vectors.getString("longText")

/** Answers like a node whose count of pending transactions lags behind. */
private class FakeNode(private val answers: Map<String, Any?> = emptyMap()) : Node {
    val calls = mutableListOf<String>()
    val sent = mutableListOf<String>()
    var failure: Throwable? = null

    override suspend fun request(method: String, params: List<Any>): Any? {
        (params.firstOrNull() as? JSONObject)?.optString("data")?.let(calls::add)
        if (method == "eth_sendRawTransaction") {
            failure?.let { throw it }
            sent += params.first() as String
            return "0xabc"
        }
        return answers[method] ?: when (method) {
            "eth_getTransactionCount" -> "0x5"
            "eth_getTransactionReceipt" -> JSONObject().put("status", "0x1")
            else -> "0x64"
        }
    }
}

private fun chain(node: Node) = Chain(node, contract, 84532, wallet)
private fun reading(result: String) = FakeNode(mapOf("eth_call" to vector("results", result)))

class ChainTest {
    @Test fun `derives the same account as other wallets`() {
        assertEquals(vector("wallet", "address"), wallet.address)
    }

    @Test fun `restores a phrase typed with stray spaces and capitals`() {
        val typed = "  " + vector("wallet", "phrase").replaceFirst(" ", "   ").replace("junk", "Junk") + "\n"
        assertEquals(wallet.address, Wallet.restore(typed)?.address)
    }

    @Test fun `refuses words that are not a recovery phrase`() {
        assertNull(Wallet.restore("not a real phrase"))
        assertNull(Wallet.restore(""))
        assertNull(Wallet.restore(vector("wallet", "phrase").replace("junk", "test")))
    }

    @Test fun `makes a different wallet each time`() {
        val made = Wallet.create()
        assertEquals(12, made.phrase.split(" ").size)
        assertNotEquals(made.address, Wallet.create().address)
        assertEquals(made.address, Wallet.restore(made.phrase)?.address)
    }

    @Test fun `signs exactly what ethers signs`() {
        val expected = vectors.getJSONObject("transaction")
        val signed = wallet.sign(
            expected.getInt("nonce").toBigInteger(), expected.getInt("gasPrice").toBigInteger(),
            expected.getInt("gasLimit").toBigInteger(), expected.getString("to"),
            expected.getString("data").hexToBytes(), expected.getLong("chainId"),
        )
        assertEquals(expected.getString("raw"), signed.toHex())
    }

    @Test fun `encodes every call the way the contract expects`() = runTest {
        val users = reading("users")
        val node = FakeNode(mapOf("eth_call" to vector("results", "noFriends")))
        val chain = chain(node)
        chain.userExists()
        chain.friends()
        chain.messages(friend)
        chain(users).users()
        chain.createAccount("Ada")
        chain.addFriend(friend, "Bo")
        chain.sendMessage(friend, longText) {}
        chain.updateProfile("Ada", "I throw pots.", byteArrayOf(3))
        val profiles = reading("profiles")
        chain(profiles).profiles(listOf(wallet.address, friend))

        assertEquals(vector("calls", "getUsers"), users.calls.single())
        assertEquals(vector("calls", "getProfiles"), profiles.calls.single())
        assertEquals(vector("calls", "checkUserExists").replace(friend.drop(2).lowercase(), wallet.address.drop(2).lowercase()), node.calls[0])
        assertEquals(
            listOf("getFriends", "readMessages", "createAccount", "addFriend", "sendMessage", "updateProfile")
                .map { vector("calls", it) },
            node.calls.drop(1),
        )
    }

    @Test fun `reads what the contract returns`() = runTest {
        assertTrue(chain(reading("userExists")).userExists())
        assertEquals(listOf(Person("Ada", wallet.address), Person("Bo", friend)), chain(reading("users")).users())
        assertEquals(listOf(Person("Bo", friend)), chain(reading("friends")).friends())
        assertEquals(emptyList<Person>(), chain(reading("noFriends")).friends())
        assertEquals(
            listOf(Message(wallet.address, longText, 1766990000), Message(friend, "", 1766990060)),
            chain(reading("messages")).messages(friend),
        )
        val profiles = chain(reading("profiles")).profiles(listOf(wallet.address, friend))
        assertEquals("I throw pots.", profiles[wallet.address]?.bio)
        assertEquals("0x03", profiles[wallet.address]?.avatar?.toHex())
        assertEquals(0, profiles[friend]?.avatar?.size)
    }

    @Test fun `asks for the next page while pages are full`() = runTest {
        val answers = mutableListOf(vector("results", "fullPageOfUsers"), vector("results", "users"))
        val node = Node { _, _ -> answers.removeAt(0) }
        assertEquals(202, chain(node).users().size)
        assertTrue(answers.isEmpty())
    }

    @Test fun `rejects an answer that is cut short`() {
        val short = FakeNode(mapOf("eth_call" to vector("results", "messages").dropLast(128)))
        assertThrows(IllegalArgumentException::class.java) { runBlocking { chain(short).messages(friend) } }
    }

    @Test fun `signs messages sent at the same moment with different nonces`() = runTest {
        val node = FakeNode()
        val chain = chain(node)
        List(3) { async { chain.sendMessage(friend, "hi") {} } }.awaitAll()
        assertEquals(listOf(5, 6, 7), node.sent.map { TransactionDecoder.decode(it).nonce.toInt() })
    }

    @Test fun `reuses the nonce after the node refuses a transaction`() = runTest {
        val node = FakeNode()
        val chain = chain(node)
        node.failure = NodeException("insufficient funds for gas * price + value")
        val refused = runCatching { chain.sendMessage(friend, "hi") {} }.exceptionOrNull()!!
        assertTrue("enough ETH" in describe(refused, "x"))
        node.failure = null
        chain.sendMessage(friend, "hi") {}
        assertEquals(5, TransactionDecoder.decode(node.sent.single()).nonce.toInt())
    }

    @Test fun `does not claim a message failed when the connection dropped while sending`() = runTest {
        val node = FakeNode().apply { failure = IOException("timeout") }
        val error = runCatching { chain(node).sendMessage(friend, "hi") {} }.exceptionOrNull()
        assertTrue(error is UnconfirmedException)
    }

    @Test fun `does not claim a message failed when the answer to sending was garbled`() = runTest {
        val node = FakeNode().apply { failure = JSONException("Not JSON") }
        val error = runCatching { chain(node).sendMessage(friend, "hi") {} }.exceptionOrNull()
        assertTrue(error is UnconfirmedException)
    }

    @Test fun `keeps waiting for a block when the node refuses one look`() = runTest {
        var looks = 0
        val node = Node { method, params ->
            if (method == "eth_getTransactionReceipt" && ++looks == 1) throw NodeException("over rate limit")
            FakeNode().request(method, params)
        }
        chain(node).sendMessage(friend, "hi") {}
        assertEquals(2, looks)
    }

    @Test fun `trusts the node's nonce again after a transaction got lost`() = runTest {
        var isLost = true
        val fake = FakeNode()
        val chain = chain(Node { method, params ->
            if (method == "eth_getTransactionReceipt" && isLost) null else fake.request(method, params)
        })
        assertTrue(runCatching { chain.sendMessage(friend, "hi") {} }.exceptionOrNull() is UnconfirmedException)
        isLost = false
        chain.sendMessage(friend, "hi") {}
        assertEquals(listOf(5, 5), fake.sent.map { TransactionDecoder.decode(it).nonce.toInt() })
    }

    @Test fun `reports a transaction the contract refused`() = runTest {
        val node = FakeNode(mapOf("eth_getTransactionReceipt" to JSONObject().put("status", "0x0")))
        val error = runCatching { chain(node).createAccount("Ada") }.exceptionOrNull()
        assertTrue(error is IllegalStateException)
    }

    @Test fun `tells news about people from news about my chats`() = runTest {
        fun topic(address: String) = "0x" + address.drop(2).lowercase().padStart(64, '0')
        fun logs(event: String, vararg parties: String) = FakeNode(
            mapOf("eth_getLogs" to JSONArray().put(
                JSONObject().put("topics", JSONArray(listOf(vector("topics", event)) + parties.map(::topic)))
            ))
        )
        suspend fun news(node: Node) = chain(node).news(1.toBigInteger(), 2.toBigInteger())
        val me = wallet.address
        assertEquals(News(people = true, chats = false), news(logs("AccountCreated", friend)))
        assertEquals(News(people = true, chats = false), news(logs("ProfileUpdated", me)))
        assertEquals(News(people = false, chats = true), news(logs("MessageSent", friend, me)))
        assertEquals(News(people = false, chats = true), news(logs("FriendAdded", me, friend)))
        assertEquals(News(people = false, chats = false), news(logs("MessageSent", friend, contract)))
        assertEquals(News(people = false, chats = false), news(FakeNode(mapOf("eth_getLogs" to JSONArray()))))
    }

    @Test fun `looks back a few blocks for news a slow node missed`() = runTest {
        val from = mutableListOf<String>()
        val chain = chain(Node { _, params ->
            from += (params.first() as JSONObject).getString("fromBlock")
            JSONArray()
        })
        chain.news(100.toBigInteger(), 101.toBigInteger())
        chain.news(2.toBigInteger(), 3.toBigInteger())
        assertEquals(listOf("0x60", "0x0"), from)
    }

    @Test fun `knows when the contract is missing`() = runTest {
        assertFalse(chain(FakeNode(mapOf("eth_getCode" to "0x"))).isDeployed())
        assertTrue(chain(FakeNode(mapOf("eth_getCode" to "0x6080"))).isDeployed())
    }

    @Test fun `counts messages since your last visit or reply`() {
        fun said(vararg senders: String) = senders.map { Message(it, "hi", 0) }
        val me = wallet.address
        assertEquals(2, countUnread(said(me, friend, friend), friend, 0))
        assertEquals(1, countUnread(said(me, friend, friend), friend, 2))
        assertEquals(0, countUnread(said(friend, me), friend, 0))
        assertEquals(1, countUnread(said(friend), friend, 9))
        assertEquals(0, countUnread(emptyList(), friend, 0))
    }

    @Test fun `translates a revert reason`() {
        val error = NodeException("execution reverted: User Is not registered")
        assertTrue("no account here yet" in describe(error, "x"))
        assertEquals("Try again.", describe(IOException("reset"), "Try again."))
    }
}

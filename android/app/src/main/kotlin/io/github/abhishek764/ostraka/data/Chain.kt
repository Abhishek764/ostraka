package io.github.abhishek764.ostraka.data

import io.github.abhishek764.ostraka.eth.Abi
import io.github.abhishek764.ostraka.eth.AbiReader
import io.github.abhishek764.ostraka.eth.Arg
import io.github.abhishek764.ostraka.eth.Node
import io.github.abhishek764.ostraka.eth.NodeException
import io.github.abhishek764.ostraka.eth.Wallet
import io.github.abhishek764.ostraka.eth.fromQuantity
import io.github.abhishek764.ostraka.eth.hexToBytes
import io.github.abhishek764.ostraka.eth.toHex
import io.github.abhishek764.ostraka.eth.toQuantity
import java.math.BigInteger
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import org.json.JSONArray
import org.json.JSONObject

// Keeps one response small enough for a node when many people have pictures.
private const val PROFILES_PER_CALL = 25
// The longest message is 3,000 bytes, so a page stays well inside what a node agrees to read.
private const val MESSAGES_PER_CALL = 50
private const val PEOPLE_PER_CALL = 200
private const val RECEIPT_CHECKS = 60
private const val RECEIPT_WAIT_MS = 1_500L
// A public address is many machines, and some lag. Looking back a little finds what one of them missed.
private val BLOCKS_LOOKED_BACK = 5.toBigInteger()

/** The transaction left the phone, but nothing shows whether a block took it. */
class UnconfirmedException(cause: Throwable? = null) : Exception("No confirmation came back", cause)

/** Which parts of the app are out of date. */
data class News(val people: Boolean, val chats: Boolean)

private val PEOPLE_EVENTS = setOf(Abi.topic("AccountCreated(address,string)"), Abi.topic("ProfileUpdated(address)"))
private val CHAT_EVENTS = setOf(Abi.topic("FriendAdded(address,address)"), Abi.topic("MessageSent(address,address)"))

/** The Ostraka contract, seen from one wallet. */
class Chain(
    private val node: Node,
    private val contract: String,
    private val chainId: Long,
    private val wallet: Wallet,
) {
    val account get() = wallet.address

    private val sending = Mutex()
    private var nextNonce = BigInteger.ZERO

    suspend fun isDeployed() = node.request("eth_getCode", listOf(contract, "latest")) != "0x"

    suspend fun balance(): BigInteger =
        (node.request("eth_getBalance", listOf(account, "latest")) as String).fromQuantity()

    suspend fun userExists() = read("checkUserExists(address)", Arg.Address(account)).bool(0)

    suspend fun users() = pages("getUsers(uint256,uint256)", PEOPLE_PER_CALL) { Person(text(0), address(1)) }

    suspend fun friends() = pages("getFriends(uint256,uint256)", PEOPLE_PER_CALL) { Person(text(1), address(0)) }

    suspend fun messages(friend: String) =
        pages("readMessages(address,uint256,uint256)", MESSAGES_PER_CALL, Arg.Address(friend)) {
            Message(address(0), text(2), uint(1).toLong())
        }

    suspend fun profiles(addresses: List<String>): Map<String, Profile> =
        addresses.chunked(PROFILES_PER_CALL).flatMap { batch ->
            batch.zip(read("getProfiles(address[])", Arg.Addresses(batch)).tuples(0) { Profile(text(0), bytes(1)) })
        }.toMap()

    suspend fun blockNumber(): BigInteger =
        (node.request("eth_blockNumber", emptyList()) as String).fromQuantity()

    /** What the contract announced after the last block seen, up to the newest one. */
    suspend fun news(lastSeen: BigInteger, newest: BigInteger): News {
        val from = (lastSeen + BigInteger.ONE - BLOCKS_LOOKED_BACK).max(BigInteger.ZERO)
        val filter = JSONObject()
            .put("address", contract).put("fromBlock", from.toQuantity()).put("toBlock", newest.toQuantity())
        val logs = node.request("eth_getLogs", listOf(filter)) as JSONArray
        val events = List(logs.length()) { index ->
            val topics = logs.getJSONObject(index).getJSONArray("topics")
            List(topics.length()) { topics.getString(it).lowercase() }
        }
        val me = account.drop(2).lowercase()
        return News(
            people = events.any { it.first() in PEOPLE_EVENTS },
            chats = events.any { it.first() in CHAT_EVENTS && it.drop(1).any { party -> party.endsWith(me) } },
        )
    }

    suspend fun createAccount(name: String) = write("createAccount(string)", Arg.Text(name))

    suspend fun addFriend(address: String, name: String) =
        write("addFriend(address,string)", Arg.Address(address), Arg.Text(name))

    /** A null avatar keeps the stored one, which saves most of the gas. */
    suspend fun updateProfile(name: String, bio: String, avatar: ByteArray?) = write(
        "updateProfile(string,string,bool,bytes)",
        Arg.Text(name), Arg.Text(bio), Arg.Bool(avatar != null), Arg.Bytes(avatar ?: ByteArray(0)),
    )

    suspend fun sendMessage(friend: String, text: String, onSent: () -> Unit) =
        write("sendMessage(address,string)", Arg.Address(friend), Arg.Text(text), onSent = onSent)

    /** Reads a list that only ever grows, one page at a time. A page that is not full is the last one. */
    private suspend fun <T> pages(signature: String, size: Int, vararg args: Arg, item: AbiReader.() -> T): List<T> {
        val items = mutableListOf<T>()
        do {
            val page = read(signature, *args, Arg.Number(items.size), Arg.Number(size)).tuples(0, item)
            items += page
        } while (page.size >= size)
        return items
    }

    private suspend fun read(signature: String, vararg args: Arg): AbiReader {
        val answer = node.request("eth_call", listOf(transaction(Abi.encodeCall(signature, *args)), "latest"))
        return AbiReader((answer as String).hexToBytes())
    }

    /** Returns once the transaction is in a block. */
    private suspend fun write(signature: String, vararg args: Arg, onSent: () -> Unit = {}) {
        val hash = broadcast(Abi.encodeCall(signature, *args))
        onSent()
        waitForBlock(hash)
    }

    /** One at a time, so two messages never get the same nonce. */
    private suspend fun broadcast(data: ByteArray): String = sending.withLock {
        val gas = quantity("eth_estimateGas", transaction(data))
        val gasPrice = quantity("eth_gasPrice")
        // A public node can lag behind what this wallet just sent.
        val nonce = quantity("eth_getTransactionCount", account, "pending").max(nextNonce)
        val signed = wallet.sign(nonce, withHeadroom(gasPrice), withHeadroom(gas), contract, data, chainId)
        val hash = try {
            node.request("eth_sendRawTransaction", listOf(signed.toHex())) as String
        } catch (error: CancellationException) {
            throw error
        } catch (refusal: NodeException) {
            throw refusal
        } catch (cause: Exception) {
            // No connection or a garbled answer. The transaction may still have arrived.
            throw UnconfirmedException(cause)
        }
        nextNonce = nonce + BigInteger.ONE
        hash
    }

    private suspend fun waitForBlock(hash: String) {
        repeat(RECEIPT_CHECKS) {
            val receipt = try {
                node.request("eth_getTransactionReceipt", listOf(hash)) as JSONObject?
            } catch (error: CancellationException) {
                throw error
            } catch (_: Exception) {
                null // It is already sent, so a failed look says nothing about it. Look again.
            }
            if (receipt != null) {
                check(receipt.getString("status") == "0x1") { "The contract refused the transaction" }
                return
            }
            delay(RECEIPT_WAIT_MS)
        }
        // It may be lost for good. Counting on from it would block every later transaction.
        sending.withLock { nextNonce = BigInteger.ZERO }
        throw UnconfirmedException()
    }

    private fun transaction(data: ByteArray) =
        JSONObject().put("from", account).put("to", contract).put("data", data.toHex())

    private suspend fun quantity(method: String, vararg params: Any) =
        (node.request(method, params.toList()) as String).fromQuantity()

    // Both can rise a little before the transaction reaches a block.
    private fun withHeadroom(value: BigInteger) = value * 5.toBigInteger() / 4.toBigInteger()
}

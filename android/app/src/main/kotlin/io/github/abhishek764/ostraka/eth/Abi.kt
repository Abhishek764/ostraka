package io.github.abhishek764.ostraka.eth

import java.io.ByteArrayOutputStream
import java.math.BigInteger
import org.web3j.crypto.Hash
import org.web3j.crypto.Keys

private const val WORD = 32
private const val ADDRESS_BYTES = 20

fun ByteArray.toHex() = joinToString("", "0x") { "%02x".format(it) }

fun String.hexToBytes(): ByteArray {
    val digits = removePrefix("0x")
    require(digits.length % 2 == 0) { "Odd number of hex digits" }
    return ByteArray(digits.length / 2) { digits.substring(it * 2, it * 2 + 2).toInt(16).toByte() }
}

/** The values the Ostraka contract takes. */
sealed interface Arg {
    data class Address(val value: String) : Arg
    data class Number(val value: Int) : Arg
    data class Bool(val value: Boolean) : Arg
    data class Text(val value: String) : Arg
    class Bytes(val value: ByteArray) : Arg
    data class Addresses(val values: List<String>) : Arg
}

object Abi {
    /** How a log names its event. */
    fun topic(event: String) = Hash.sha3(event.toByteArray()).toHex()

    fun encodeCall(signature: String, vararg args: Arg): ByteArray {
        val heads = ByteArrayOutputStream()
        val tails = ByteArrayOutputStream()
        for (arg in args) {
            val tail = when (arg) {
                is Arg.Address -> null.also { heads.write(address(arg.value)) }
                is Arg.Number -> null.also { heads.write(number(arg.value)) }
                is Arg.Bool -> null.also { heads.write(number(if (arg.value) 1 else 0)) }
                is Arg.Text -> bytes(arg.value.toByteArray())
                is Arg.Bytes -> bytes(arg.value)
                is Arg.Addresses ->
                    arg.values.fold(number(arg.values.size)) { encoded, value -> encoded + address(value) }
            } ?: continue
            heads.write(number(args.size * WORD + tails.size()))
            tails.write(tail)
        }
        return Hash.sha3(signature.toByteArray()).copyOf(4) + heads.toByteArray() + tails.toByteArray()
    }

    private fun number(value: Int) = leftPad(value.toBigInteger().toByteArray())
    private fun address(value: String) = leftPad(value.hexToBytes())
    private fun leftPad(value: ByteArray) = ByteArray(WORD - value.size) + value

    private fun bytes(value: ByteArray): ByteArray {
        val padding = (WORD - value.size % WORD) % WORD
        return number(value.size) + value + ByteArray(padding)
    }
}

/** Reads the fields of one tuple. Every offset inside it counts from [base]. */
class AbiReader(private val data: ByteArray, private val base: Int = 0) {
    fun uint(slot: Int): BigInteger = BigInteger(1, word(base + slot * WORD))
    fun bool(slot: Int) = uint(slot).signum() != 0
    fun text(slot: Int) = String(bytes(slot))

    fun address(slot: Int): String =
        Keys.toChecksumAddress(word(base + slot * WORD).copyOfRange(WORD - ADDRESS_BYTES, WORD).toHex())

    fun bytes(slot: Int): ByteArray {
        val start = target(slot)
        return slice(start + WORD, length(start))
    }

    /** An array of tuples that hold at least one text or bytes field. */
    fun <T> tuples(slot: Int, read: AbiReader.() -> T): List<T> {
        val start = target(slot)
        val items = AbiReader(data, start + WORD)
        val count = length(start)
        // Each item takes at least one word, so a bigger count cannot be honest.
        require(count <= data.size / WORD) { "Array is longer than its data" }
        return List(count) { AbiReader(data, items.target(it)).read() }
    }

    private fun target(slot: Int) = Math.addExact(base, uint(slot).intValueExact())
    private fun length(at: Int) = BigInteger(1, word(at)).intValueExact()
    private fun word(at: Int) = slice(at, WORD)

    private fun slice(start: Int, size: Int): ByteArray {
        require(start >= 0 && size >= 0 && start <= data.size - size) { "Answer from the node is cut short" }
        return data.copyOfRange(start, start + size)
    }
}

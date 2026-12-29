package io.github.abhishek764.ostraka.eth

import java.math.BigInteger
import java.security.SecureRandom
import org.web3j.crypto.Bip32ECKeyPair
import org.web3j.crypto.Bip32ECKeyPair.HARDENED_BIT
import org.web3j.crypto.Credentials
import org.web3j.crypto.Keys
import org.web3j.crypto.MnemonicUtils
import org.web3j.crypto.RawTransaction
import org.web3j.crypto.TransactionEncoder

private const val ENTROPY_BYTES = 16

class Wallet private constructor(val phrase: String) {
    // m/44'/60'/0'/0/0, the first account in MetaMask and most other wallets.
    private val credentials = Credentials.create(
        Bip32ECKeyPair.deriveKeyPair(
            Bip32ECKeyPair.generateKeyPair(MnemonicUtils.generateSeed(phrase, "")),
            intArrayOf(44 or HARDENED_BIT, 60 or HARDENED_BIT, 0 or HARDENED_BIT, 0, 0),
        )
    )
    val address: String = Keys.toChecksumAddress(credentials.address)

    /** Names one exact gas price, so a cheap network is never tipped more than it asks. */
    fun sign(
        nonce: BigInteger, gasPrice: BigInteger, gasLimit: BigInteger, to: String, data: ByteArray, chainId: Long,
    ): ByteArray {
        val transaction =
            RawTransaction.createTransaction(nonce, gasPrice, gasLimit, to, BigInteger.ZERO, data.toHex())
        return TransactionEncoder.signMessage(transaction, chainId, credentials)
    }

    companion object {
        fun create(): Wallet =
            Wallet(MnemonicUtils.generateMnemonic(ByteArray(ENTROPY_BYTES).also(SecureRandom()::nextBytes)))

        /** Null when the words are not a valid recovery phrase. */
        fun restore(typed: String): Wallet? {
            val phrase = typed.trim().lowercase().split(Regex("\\s+")).joinToString(" ")
            return if (MnemonicUtils.validateMnemonic(phrase)) Wallet(phrase) else null
        }
    }
}

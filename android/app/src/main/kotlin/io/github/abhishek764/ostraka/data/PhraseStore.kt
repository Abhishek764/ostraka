package io.github.abhishek764.ostraka.data

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

private const val PROVIDER = "AndroidKeyStore"
private const val KEY_ALIAS = "recovery-phrase"
private const val CIPHER = "AES/GCM/NoPadding"
private const val TAG_BITS = 128
private const val NONCE_BYTES = 12

interface PhraseStore {
    /** Null when nothing is saved. Throws when something is saved but cannot be read. */
    fun read(): String?
    fun write(phrase: String)
}

/** Encrypts the recovery phrase with a key that the phone's key store never gives out. */
class KeystorePhraseStore(context: Context) : PhraseStore {
    private val preferences = context.getSharedPreferences("wallet", Context.MODE_PRIVATE)

    override fun read(): String? {
        val saved = Base64.decode(preferences.getString(KEY_ALIAS, null) ?: return null, Base64.NO_WRAP)
        val cipher = Cipher.getInstance(CIPHER)
        cipher.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(TAG_BITS, saved, 0, NONCE_BYTES))
        return String(cipher.doFinal(saved, NONCE_BYTES, saved.size - NONCE_BYTES))
    }

    override fun write(phrase: String) {
        val cipher = Cipher.getInstance(CIPHER)
        cipher.init(Cipher.ENCRYPT_MODE, key())
        val saved = cipher.iv + cipher.doFinal(phrase.toByteArray())
        val isSaved = preferences.edit().putString(KEY_ALIAS, Base64.encodeToString(saved, Base64.NO_WRAP)).commit()
        check(isSaved) { "The phone did not save the recovery phrase" }
    }

    private fun key(): SecretKey {
        val existing = KeyStore.getInstance(PROVIDER).apply { load(null) }.getKey(KEY_ALIAS, null)
        if (existing != null) return existing as SecretKey
        val spec = KeyGenParameterSpec
            .Builder(KEY_ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .build()
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, PROVIDER).apply { init(spec) }.generateKey()
    }
}

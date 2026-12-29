package io.github.abhishek764.ostraka.eth

import java.io.IOException
import java.math.BigInteger
import java.net.HttpURLConnection
import java.net.URL
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject

private const val TIMEOUT_MS = 15_000

/** The node understood the request and refused it, for example because the contract reverted. */
class NodeException(message: String) : Exception(message)

fun BigInteger.toQuantity() = "0x${toString(16)}"
fun String.fromQuantity() = BigInteger(removePrefix("0x"), 16)

/** Talks JSON-RPC. Returns null for a JSON null, such as the receipt of a pending transaction. */
fun interface Node {
    suspend fun request(method: String, params: List<Any>): Any?
}

class HttpNode(private val url: String) : Node {
    override suspend fun request(method: String, params: List<Any>): Any? = withContext(Dispatchers.IO) {
        val body = JSONObject()
            .put("jsonrpc", "2.0").put("id", 1).put("method", method).put("params", JSONArray(params))
        val answer = JSONObject(post(body.toString()))
        answer.optJSONObject("error")?.let { throw NodeException(it.optString("message")) }
        answer.opt("result").takeUnless { it == JSONObject.NULL }
    }

    private fun post(body: String): String {
        val connection = URL(url).openConnection() as HttpURLConnection
        try {
            connection.requestMethod = "POST"
            connection.doOutput = true
            connection.connectTimeout = TIMEOUT_MS
            connection.readTimeout = TIMEOUT_MS
            connection.setRequestProperty("Content-Type", "application/json")
            connection.outputStream.use { it.write(body.toByteArray()) }
            if (connection.responseCode != HttpURLConnection.HTTP_OK)
                throw IOException("The node answered ${connection.responseCode}")
            return connection.inputStream.bufferedReader().use { it.readText() }
        } finally {
            connection.disconnect()
        }
    }
}

package io.github.abhishek764.ostraka.data

data class Person(val name: String, val address: String)

data class Message(val sender: String, val text: String, val sentAtSeconds: Long)

class Profile(val bio: String, val avatar: ByteArray)

/** The life of an outgoing message, before the chain has it. */
enum class Stage { SIGNING, MINING, FAILED }

data class Outgoing(val id: Long, val text: String, val stage: Stage, val error: String = "")

/** Messages from the friend that are newer than your last visit and your last reply. */
fun countUnread(messages: List<Message>, friend: String, readCount: Int): Int {
    val lastOwn = messages.indexOfLast { it.sender != friend } + 1
    // Messages are never deleted, so a higher count was saved on a chain since reset.
    val visited = if (readCount > messages.size) 0 else readCount
    return messages.size - maxOf(visited, lastOwn)
}

fun shortAddress(address: String) = "${address.take(6)}…${address.takeLast(4)}"

fun matches(query: String, vararg fields: String): Boolean {
    val needle = query.trim()
    return needle.isEmpty() || fields.any { it.contains(needle, ignoreCase = true) }
}

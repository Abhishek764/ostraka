package io.github.abhishek764.ostraka.data

private val REFUSALS = listOf(
    "USER already Exist" to "This wallet already has an account.",
    "Username cannot be empty" to "Enter a name first.",
    "User cannot add themselves as friend" to "That is your own address.",
    "These User are already friends" to "You are already friends with this person.",
    "User is not registered" to "That address has no account here yet. Ask them to create one first.",
    "Name is too long" to "That name is too long. Choose a shorter one.",
    "Message is too long" to "This message is too long to store. Split it in two.",
    "Bio is too long" to "That bio is too long. Shorten it, then save again.",
    "Avatar is too big" to "That picture is too big to store. Try another one.",
    "create an account first" to "Create an account first.",
    "You are not friend with the given user" to "Add this person as a friend before you write to them.",
    "insufficient funds" to "This wallet does not have enough ETH to pay for gas.",
    // What a node says when the wallet cannot even cover the estimate.
    "gas required exceeds allowance" to "This wallet does not have enough ETH to pay for gas.",
)

/** Says what went wrong in words a person can act on. */
fun describe(error: Throwable, fallback: String): String =
    REFUSALS.firstOrNull { (reason) -> error.message.orEmpty().contains(reason, ignoreCase = true) }?.second
        ?: if (error is UnconfirmedException) "No confirmation came back. Check whether it worked before you try again."
        else fallback

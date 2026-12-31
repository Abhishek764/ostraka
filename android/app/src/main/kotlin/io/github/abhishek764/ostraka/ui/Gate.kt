package io.github.abhishek764.ostraka.ui

import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import io.github.abhishek764.ostraka.BuildConfig
import io.github.abhishek764.ostraka.ChatState
import io.github.abhishek764.ostraka.ChatViewModel
import io.github.abhishek764.ostraka.R
import io.github.abhishek764.ostraka.Screen
import java.math.BigInteger
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch

private const val FAUCET_URL = "https://docs.base.org/base-chain/network-information/network-faucets"

private val FACTS = listOf(
    Triple("wallet", "Your wallet is the login", "It is made on this phone. No password, no email address."),
    Triple("block", "Each message is a transaction", "It goes out when you tap send, and your wallet pays the gas."),
    Triple("eye", "Anyone can read it, for good", "Nothing here is encrypted, and nothing can be deleted."),
)

/** Runs one task at a time and keeps what went wrong with it. */
class Task(private val scope: CoroutineScope) {
    var isBusy by mutableStateOf(false)
        private set
    var error by mutableStateOf("")

    fun run(action: suspend () -> Unit) {
        if (isBusy) return
        isBusy = true
        error = ""
        scope.launch {
            try {
                action()
            } catch (failure: Exception) {
                error = failure.message.orEmpty()
            } finally {
                isBusy = false
            }
        }
    }
}

@Composable
fun rememberTask(): Task {
    val scope = rememberCoroutineScope()
    return remember { Task(scope) }
}

/** The next step a person has to take before they can chat. */
@Composable
fun Gate(state: ChatState, chat: ChatViewModel) = FieldTheme {
    Surface(Modifier.fillMaxSize()) {
        Column(
            Modifier.safeDrawingPadding().imePadding().verticalScroll(rememberScrollState()).padding(24.dp),
            verticalArrangement = Arrangement.spacedBy(20.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Image(painterResource(R.mipmap.ic_launcher_foreground), null, Modifier.size(52.dp))
                Text("Ostraka", style = MaterialTheme.typography.titleLarge)
            }
            when (state.screen) {
                Screen.STARTING -> CircularProgressIndicator(
                    Modifier.padding(top = 40.dp).semantics { contentDescription = "Opening your chats" }
                )
                Screen.NO_WALLET -> NoWallet(chat)
                Screen.NEEDS_ACCOUNT -> CreateAccount(state, chat)
                Screen.NO_CONTRACT -> Step(
                    "Ostraka is not open yet",
                    "The chat contract is not on ${BuildConfig.CHAIN_NAME} yet. Your wallet is saved on this phone. Check again later.",
                ) { PrimaryButton("Check again", onClick = chat::open) }
                Screen.WALLET_LOCKED -> Step(
                    "Could not open your wallet",
                    "This phone did not unlock the saved recovery phrase. Unlock the phone or restart it, then try again.",
                ) { PrimaryButton("Try again", onClick = chat::open) }
                Screen.OFFLINE, Screen.READY -> Step(
                    "Could not reach the network", "Check your internet connection, then try again.",
                ) { PrimaryButton("Try again", onClick = chat::open) }
            }
        }
    }
}

@Composable
private fun Step(title: String, text: String, action: @Composable () -> Unit) {
    Text(title, Modifier.padding(top = 24.dp), style = MaterialTheme.typography.displaySmall)
    Text(text, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyLarge)
    Column(Modifier.widthIn(max = 420.dp), Arrangement.spacedBy(12.dp)) { action() }
}

@Composable
private fun Problem(message: String) {
    if (message.isNotEmpty()) Text(message, color = MaterialTheme.colorScheme.error)
}

@Composable
private fun NoWallet(chat: ChatViewModel) {
    val task = rememberTask()
    var isRestoring by rememberSaveable { mutableStateOf(false) }
    // Not saved across restarts on purpose: Android would write it to disk unencrypted.
    var phrase by remember { mutableStateOf("") }

    if (isRestoring) Step("Restore your wallet", "Type the 12 words you wrote down, in order.") {
        KeepOffScreenshots()
        Entry(
            "Recovery phrase", phrase, { phrase = it }, !task.isBusy, singleLine = false, error = task.error,
            help = "Only use a wallet made for Ostraka, never one that holds real money.",
            // A keyboard for passwords does not learn the words or send them off for suggestions.
            keyboard = KeyboardOptions(autoCorrectEnabled = false, keyboardType = KeyboardType.Password),
        )
        PrimaryButton(if (task.isBusy) "Restoring…" else "Restore wallet", !task.isBusy && phrase.isNotBlank()) {
            task.run { chat.restoreWallet(phrase) }
        }
        PlainButton("Back", !task.isBusy) { isRestoring = false; task.error = "" }
    } else Step(
        "Write it once. It stays.",
        "Message friends from a wallet made on this phone. Every word is kept on the chain, in public.",
    ) {
        PrimaryButton(if (task.isBusy) "Making your wallet…" else "Create a wallet", !task.isBusy) {
            task.run { chat.createWallet() }
        }
        PlainButton("Restore a wallet", !task.isBusy) { isRestoring = true }
        Problem(task.error)
    }
    Facts()
}

@Composable
private fun Facts() {
    HorizontalDivider(Modifier.padding(top = 12.dp))
    for ((icon, fact, detail) in FACTS) Row(horizontalArrangement = Arrangement.spacedBy(14.dp)) {
        Glyph(icon, size = 24.dp)
        Column {
            Text(fact, style = MaterialTheme.typography.titleMedium)
            Text(detail, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
        }
    }
}

@Composable
private fun CreateAccount(state: ChatState, chat: ChatViewModel) {
    val task = rememberTask()
    val links = LocalUriHandler.current
    var name by rememberSaveable { mutableStateOf("") }
    val isFunded = state.balance?.let { it > BigInteger.ZERO }

    if (isFunded == false) Step(
        "Get some free test ETH",
        "Every change on the chain costs a little gas. On ${BuildConfig.CHAIN_NAME} that is test money, and it is free. Copy your address, then paste it into a faucet.",
    ) {
        CopyableAddress(state.account)
        PrimaryButton("Find a faucet") { links.openUri(FAUCET_URL) }
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
            CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp)
            Text("Waiting for it to arrive…", color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    } else Step(
        "Choose the name friends will see",
        "One name per wallet. It is public. You can change it later and add a picture.",
    ) {
        Entry("Your name", name, { name = it.take(MAX_NAME_LENGTH) }, !task.isBusy, error = task.error)
        PrimaryButton(
            if (task.isBusy) "Waiting for a block…" else "Create account",
            isFunded == true && !task.isBusy && name.isNotBlank(),
        ) { task.run { chat.createAccount(name.trim()) } }
    }
    Spacer(Modifier.size(8.dp))
}

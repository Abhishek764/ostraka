package io.github.abhishek764.ostraka.ui

import android.util.Log
import android.view.WindowManager
import androidx.activity.compose.LocalActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts.PickVisualMedia
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.DialogWindowProvider
import io.github.abhishek764.ostraka.BuildConfig
import io.github.abhishek764.ostraka.ChatState
import io.github.abhishek764.ostraka.ChatViewModel
import io.github.abhishek764.ostraka.data.Person
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

const val MAX_NAME_LENGTH = 40
// At most three bytes for each UTF-16 unit, which fits the 480 bytes the contract allows.
private const val MAX_BIO_LENGTH = 160
private val ADDRESS = Regex("0x[0-9a-fA-F]{40}")

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun Sheet(title: String, onClose: () -> Unit, content: @Composable () -> Unit) =
    ModalBottomSheet(onClose, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = Paper) {
        Column(
            Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(24.dp, 0.dp, 24.dp, 24.dp),
            Arrangement.spacedBy(14.dp),
        ) {
            Text(title, style = MaterialTheme.typography.headlineSmall)
            content()
        }
    }

@Composable
fun AddFriendSheet(knownAddress: String, knownName: String, chat: ChatViewModel, onClose: () -> Unit) {
    val task = rememberTask()
    var address by rememberSaveable { mutableStateOf(knownAddress) }
    var name by rememberSaveable { mutableStateOf(knownName) }
    val isValid = ADDRESS.matches(address.trim())

    Sheet("Add a friend", onClose) {
        Entry(
            "Wallet address", address, { address = it }, !task.isBusy && knownAddress.isEmpty(),
            error = if (address.isBlank() || isValid) "" else "An address starts with 0x and has 42 characters.",
        )
        Entry(
            "Name", name, { name = it.take(MAX_NAME_LENGTH) }, !task.isBusy,
            help = "Only names this person in your list. It is stored in public.",
        )
        if (task.error.isNotEmpty()) Text(task.error, color = MaterialTheme.colorScheme.error)
        PrimaryButton(if (task.isBusy) "Waiting for a block…" else "Add friend", !task.isBusy && isValid && name.isNotBlank()) {
            task.run {
                chat.addFriend(address.trim(), name.trim())
                onClose()
            }
        }
    }
}

@Composable
private fun ProfileHead(name: String, address: String, state: ChatState) =
    Row(horizontalArrangement = Arrangement.spacedBy(16.dp), verticalAlignment = Alignment.CenterVertically) {
        Avatar(name, address, state.profiles[address]?.avatar, 80.dp)
        Text(state.profiles[address]?.bio.orEmpty().ifEmpty { "No bio yet." }, Modifier.weight(1f))
    }

@Composable
private fun Fact(label: String, content: @Composable () -> Unit) {
    HorizontalDivider()
    Column {
        Text(label, color = Muted, style = MaterialTheme.typography.labelMedium)
        content()
    }
}

/** A friend's profile. You named them yourself, so it also shows the name they chose. */
@Composable
fun PersonSheet(friend: Person, state: ChatState, onClose: () -> Unit) = Sheet(friend.name, onClose) {
    ProfileHead(friend.name, friend.address, state)
    Fact("Name they chose") { Text(state.users.firstOrNull { it.address == friend.address }?.name ?: friend.name) }
    Fact("Wallet address") { CopyableAddress(friend.address) }
}

@Composable
fun AccountSheet(state: ChatState, chat: ChatViewModel, onClose: () -> Unit) {
    var isEditing by rememberSaveable { mutableStateOf(false) }
    if (isEditing) return Sheet("Edit profile", onClose) { ProfileForm(state, chat) { isEditing = false } }
    Sheet(state.myName, onClose) {
        ProfileHead(state.myName, state.account, state)
        PlainButton("Edit profile", state.profiles.containsKey(state.account)) { isEditing = true }
        Fact("Your address") { CopyableAddress(state.account) }
        Fact("Network") { Text(BuildConfig.CHAIN_NAME) }
        Fact("Recovery phrase") { RecoveryPhrase(chat) }
    }
}

@Composable
private fun RecoveryPhrase(chat: ChatViewModel) = Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
    var isShown by remember { mutableStateOf(false) }
    Text("Your account lives on this phone. Write down these 12 words, or you lose the account with the phone. Anyone who has them can use the account.")
    if (isShown) {
        KeepOffScreenshots()
        Text(
            chat.recoveryPhrase(),
            Modifier.fillMaxWidth().border(1.dp, Rule, MaterialTheme.shapes.medium).padding(14.dp),
            fontFamily = Mono,
        )
    }
    PlainButton(if (isShown) "Hide recovery phrase" else "Show recovery phrase") { isShown = !isShown }
}

/** Covers screenshots, recordings and the app switcher. A sheet has a window of its own, apart from the activity's. */
@Composable
fun KeepOffScreenshots() {
    val view = LocalView.current
    val window = (view.parent as? DialogWindowProvider)?.window ?: LocalActivity.current?.window
    DisposableEffect(window) {
        window?.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        onDispose { window?.clearFlags(WindowManager.LayoutParams.FLAG_SECURE) }
    }
}

@Composable
private fun ProfileForm(state: ChatState, chat: ChatViewModel, onDone: () -> Unit) {
    val stored = state.profiles.getValue(state.account)
    val task = rememberTask()
    var name by rememberSaveable { mutableStateOf(state.myName) }
    var bio by rememberSaveable { mutableStateOf(stored.bio) }
    var avatar by rememberSaveable { mutableStateOf(stored.avatar) }

    AvatarPicker(name, state.account, avatar, !task.isBusy) { avatar = it }
    Entry(
        "Your name", name, { name = it.take(MAX_NAME_LENGTH) }, !task.isBusy,
        help = "Friends who already added you keep the name they saved.",
    )
    Entry(
        "Bio", bio, { bio = it.take(MAX_BIO_LENGTH) }, !task.isBusy, singleLine = false,
        help = "${bio.length} of $MAX_BIO_LENGTH characters",
    )
    Text(
        "Your profile is public. Old versions stay in the chain’s history, even after you change it.",
        color = Muted, style = MaterialTheme.typography.bodyMedium,
    )
    if (task.error.isNotEmpty()) Text(task.error, color = MaterialTheme.colorScheme.error)
    PrimaryButton(if (task.isBusy) "Waiting for a block…" else "Save profile", !task.isBusy && name.isNotBlank()) {
        val isNewAvatar = !avatar.contentEquals(stored.avatar)
        if (name.trim() == state.myName && bio.trim() == stored.bio && !isNewAvatar) onDone()
        else task.run {
            chat.saveProfile(name.trim(), bio.trim(), avatar.takeIf { isNewAvatar })
            onDone()
        }
    }
    PlainButton("Cancel", !task.isBusy, onClick = onDone)
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun AvatarPicker(
    name: String, address: String, avatar: ByteArray, isEnabled: Boolean, onPick: (ByteArray) -> Unit,
) {
    val reading = rememberTask()
    val resolver = LocalContext.current.contentResolver
    val gallery = rememberLauncherForActivityResult(PickVisualMedia()) { uri ->
        if (uri != null) reading.run {
            val picture = withContext(Dispatchers.Default) {
                try {
                    pictureToAvatar(resolver, uri)
                } catch (error: java.io.IOException) {
                    Log.w("Ostraka", "Could not open the picture", error)
                    throw Exception("Could not open that file. Try another picture.", error)
                }
            }
            onPick(picture)
        }
    }

    Avatar(name, address, avatar, 80.dp)
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Choice("First letter of your name", avatar.isEmpty(), isEnabled, { onPick(ByteArray(0)) }) {
            Text(firstLetter(name), fontWeight = FontWeight.SemiBold)
        }
        DESIGNS.forEachIndexed { index, (label) ->
            Choice(label, designOf(avatar) == index, isEnabled, { onPick(byteArrayOf(index.toByte())) }) {
                DesignMark(index, 26.dp)
            }
        }
    }
    PlainButton(if (reading.isBusy) "Reading the picture…" else "Use a picture", isEnabled && !reading.isBusy) {
        gallery.launch(PickVisualMediaRequest(PickVisualMedia.ImageOnly))
    }
    Text(
        reading.error.ifEmpty { "A design costs very little gas. A picture is shrunk to 96 pixels first and costs far more." },
        color = if (reading.error.isEmpty()) Muted else MaterialTheme.colorScheme.error,
        style = MaterialTheme.typography.bodyMedium,
    )
}

@Composable
private fun Choice(
    label: String, isSelected: Boolean, isEnabled: Boolean, onClick: () -> Unit, mark: @Composable () -> Unit,
) = Box(
    Modifier.size(48.dp).clip(MaterialTheme.shapes.medium)
        .border(if (isSelected) 2.dp else 1.dp, if (isSelected) Accent else Rule, MaterialTheme.shapes.medium)
        .selectable(isSelected, isEnabled, Role.RadioButton, onClick = onClick).semantics { contentDescription = label },
    contentAlignment = Alignment.Center,
) { mark() }

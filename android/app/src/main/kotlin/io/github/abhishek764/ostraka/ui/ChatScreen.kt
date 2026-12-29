package io.github.abhishek764.ostraka.ui

import android.text.format.DateUtils
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledIconButton
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.LifecycleResumeEffect
import io.github.abhishek764.ostraka.ChatState
import io.github.abhishek764.ostraka.ChatViewModel
import io.github.abhishek764.ostraka.data.Message
import io.github.abhishek764.ostraka.data.Outgoing
import io.github.abhishek764.ostraka.data.Person
import io.github.abhishek764.ostraka.data.Stage
import io.github.abhishek764.ostraka.data.shortAddress
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

private const val MS_PER_SECOND = 1000L
private const val COMPOSER_LINES = 5

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ChatScreen(friend: Person, state: ChatState, chat: ChatViewModel, onBack: () -> Unit) {
    var showsPerson by rememberSaveable { mutableStateOf(false) }
    val messages = state.conversations[friend.address].orEmpty()
    // Read means it was on screen, not that it arrived while the app was in the background.
    LifecycleResumeEffect(friend.address, messages.size) {
        chat.markRead(friend.address, messages.size)
        onPauseOrDispose {}
    }

    Scaffold(
        topBar = {
            Column {
                TopAppBar(
                    navigationIcon = { IconButton(onBack) { Glyph("back", "Back to all chats") } },
                    title = {
                        Row(
                            Modifier.clip(MaterialTheme.shapes.medium)
                                .clickable(onClickLabel = "View profile") { showsPerson = true }.padding(end = 12.dp),
                            Arrangement.spacedBy(12.dp), Alignment.CenterVertically,
                        ) {
                            Avatar(friend.name, friend.address, state.profiles[friend.address]?.avatar, 40.dp)
                            Column {
                                Text(friend.name, maxLines = 1, overflow = TextOverflow.Ellipsis, style = MaterialTheme.typography.titleMedium)
                                Text(shortAddress(friend.address), color = Muted, fontFamily = Mono, style = MaterialTheme.typography.bodySmall)
                            }
                        }
                    },
                )
                StaleNotice(state.isStale)
            }
        },
        bottomBar = { Composer(friend) { chat.send(friend.address, it) } },
        containerColor = PaperGreen,
    ) { padding ->
        Conversation(friend, state, messages, chat, Modifier.padding(padding))
    }
    if (showsPerson) PersonSheet(friend, state) { showsPerson = false }
}

@Composable
private fun Conversation(
    friend: Person, state: ChatState, messages: List<Message>, chat: ChatViewModel, modifier: Modifier,
) {
    val outbox = state.outbox[friend.address].orEmpty()
    if (messages.isEmpty() && outbox.isEmpty()) return Text(
        "Nothing here yet. Write the first message to ${friend.name}.", modifier.padding(24.dp), color = Muted,
    )

    val list = rememberLazyListState()
    LaunchedEffect(outbox.lastOrNull()?.id) { list.scrollToItem(0) }
    // Reversed, so the newest message stays in view as others arrive.
    LazyColumn(modifier.fillMaxSize().padding(horizontal = 14.dp), list, reverseLayout = true) {
        items(outbox.asReversed(), key = { "out-${it.id}" }) { message ->
            Bubble(message.text, isOwn = true) { OutgoingStatus(message, friend, chat) }
        }
        itemsIndexed(messages.asReversed(), key = { index, _ -> messages.size - index }) { index, message ->
            val previous = messages.getOrNull(messages.lastIndex - index - 1)
            Column {
                if (previous == null || dayOf(previous) != dayOf(message)) DayLabel(message)
                Bubble(message.text, isOwn = message.sender == state.account) {
                    Text(clockTime(message), color = Muted, style = MaterialTheme.typography.bodySmall)
                }
            }
        }
    }
}

private fun dayOf(message: Message): LocalDate =
    Instant.ofEpochSecond(message.sentAtSeconds).atZone(ZoneId.systemDefault()).toLocalDate()

@Composable
private fun clockTime(message: Message): String = DateUtils.formatDateTime(
    LocalContext.current, message.sentAtSeconds * MS_PER_SECOND, DateUtils.FORMAT_SHOW_TIME,
)

@Composable
private fun DayLabel(message: Message) = Text(
    DateUtils.getRelativeTimeSpanString(
        message.sentAtSeconds * MS_PER_SECOND, System.currentTimeMillis(), DateUtils.DAY_IN_MILLIS, DateUtils.FORMAT_SHOW_DATE,
    ).toString(),
    Modifier.fillMaxWidth().padding(vertical = 14.dp), color = Muted, textAlign = TextAlign.Center,
    style = MaterialTheme.typography.labelMedium,
)

@Composable
private fun Bubble(text: String, isOwn: Boolean, status: @Composable () -> Unit) = Box(
    Modifier.fillMaxWidth().padding(vertical = 4.dp),
    contentAlignment = if (isOwn) Alignment.CenterEnd else Alignment.CenterStart,
) {
    Column(Modifier.widthIn(max = 310.dp), horizontalAlignment = if (isOwn) Alignment.End else Alignment.Start) {
        SelectionContainer {
            Text(
                text,
                Modifier.clip(RoundedCornerShape(14.dp)).background(if (isOwn) AccentSoft else Light).padding(14.dp, 10.dp),
            )
        }
        status()
    }
}

@Composable
private fun OutgoingStatus(message: Outgoing, friend: Person, chat: ChatViewModel) = when (message.stage) {
    Stage.SIGNING -> Text("Sending…", color = Muted, style = MaterialTheme.typography.bodySmall)
    Stage.MINING -> Text("Waiting for a block…", color = Muted, style = MaterialTheme.typography.bodySmall)
    Stage.FAILED -> Column(horizontalAlignment = Alignment.End) {
        Text(message.error, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall, textAlign = TextAlign.End)
        Row {
            TextButton({ chat.discard(friend.address, message) }) { Text("Discard") }
            TextButton({ chat.retry(friend.address, message) }) { Text("Send again") }
        }
    }
}

@Composable
private fun Composer(friend: Person, onSend: (String) -> Unit) {
    var draft by rememberSaveable(friend.address) { mutableStateOf("") }
    Row(
        Modifier.fillMaxWidth().background(Paper).navigationBarsPadding().imePadding().padding(12.dp, 10.dp),
        Arrangement.spacedBy(10.dp), Alignment.Bottom,
    ) {
        OutlinedTextField(
            draft, { draft = it }, Modifier.weight(1f), placeholder = { Text("Write a public message") },
            maxLines = COMPOSER_LINES, shape = MaterialTheme.shapes.medium,
            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
        )
        FilledIconButton(
            { onSend(draft.trim()); draft = "" }, Modifier.padding(bottom = 4.dp), enabled = draft.isNotBlank(),
            shape = MaterialTheme.shapes.medium,
        ) { Glyph("send", "Send") }
    }
}

package io.github.abhishek764.ostraka.ui

import android.text.format.DateUtils
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Badge
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import io.github.abhishek764.ostraka.ChatState
import io.github.abhishek764.ostraka.ChatViewModel
import io.github.abhishek764.ostraka.data.Person
import io.github.abhishek764.ostraka.data.matches
import io.github.abhishek764.ostraka.data.shortAddress

private const val MS_PER_SECOND = 1000L

private enum class Tab(val label: String, val icon: String) { CHATS("Chats", "chats"), PEOPLE("People", "people") }

/** An empty address means the person types one. */
private data class Adding(val address: String = "", val name: String = "")

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun Home(state: ChatState, chat: ChatViewModel) {
    var tab by rememberSaveable { mutableStateOf(Tab.CHATS) }
    var openAddress by rememberSaveable { mutableStateOf<String?>(null) }
    var adding by remember { mutableStateOf<Adding?>(null) }
    var showsAccount by rememberSaveable { mutableStateOf(false) }

    val friend = state.friends.firstOrNull { it.address == openAddress }
    if (friend != null) {
        BackHandler { openAddress = null }
        ChatScreen(friend, state, chat, onBack = { openAddress = null })
        return
    }
    BackHandler(tab != Tab.CHATS) { tab = Tab.CHATS }

    Scaffold(
        topBar = {
            Column {
                TopAppBar(
                    title = { Text(if (tab == Tab.CHATS) "Ostraka" else "People", style = MaterialTheme.typography.headlineSmall) },
                    actions = {
                        IconButton({ showsAccount = true }, Modifier.semantics { contentDescription = "Your account" }) {
                            Avatar(state.myName, state.account, state.profiles[state.account]?.avatar, 38.dp)
                        }
                    },
                )
                StaleNotice(state.isStale)
            }
        },
        bottomBar = {
            NavigationBar {
                for (option in Tab.entries) NavigationBarItem(
                    selected = tab == option, onClick = { tab = option },
                    icon = { Glyph(option.icon) }, label = { Text(option.label) },
                )
            }
        },
        floatingActionButton = {
            if (tab == Tab.CHATS) FloatingActionButton({ adding = Adding() }) { Glyph("plus", "Add a friend") }
        },
    ) { padding ->
        val inside = Modifier.padding(padding)
        when (tab) {
            Tab.CHATS -> Chats(state, inside, onOpen = { openAddress = it }, onFindPeople = { tab = Tab.PEOPLE })
            Tab.PEOPLE -> People(
                state, inside, onOpen = { openAddress = it }, onAdd = { adding = Adding(it.address, it.name) },
            )
        }
    }

    adding?.let { AddFriendSheet(it.address, it.name, chat) { adding = null } }
    if (showsAccount) AccountSheet(state, chat) { showsAccount = false }
}

@Composable
fun StaleNotice(isStale: Boolean) {
    if (isStale) Text(
        "No connection. New messages will show when it is back.",
        Modifier.fillMaxWidth().background(MaterialTheme.colorScheme.error).padding(16.dp, 6.dp),
        color = Light, style = MaterialTheme.typography.bodySmall,
    )
}

@Composable
private fun Chats(state: ChatState, modifier: Modifier, onOpen: (String) -> Unit, onFindPeople: () -> Unit) {
    if (state.friends.isEmpty()) return Column(modifier.padding(24.dp), Arrangement.spacedBy(12.dp)) {
        Text("No chats yet", style = MaterialTheme.typography.headlineSmall)
        Text("Add a friend to start one. They need an Ostraka account too.", color = Muted)
        PlainButton("Find people", onClick = onFindPeople)
    }

    val newestFirst = state.friends.sortedByDescending { state.conversations[it.address]?.lastOrNull()?.sentAtSeconds ?: 0 }
    LazyColumn(modifier.fillMaxSize()) {
        items(newestFirst, key = { it.address }) { friend -> ChatRow(friend, state) { onOpen(friend.address) } }
    }
}

@Composable
private fun ChatRow(friend: Person, state: ChatState, onClick: () -> Unit) {
    val last = state.conversations[friend.address]?.lastOrNull()
    val unread = state.unread(friend.address)
    PersonRow(friend, state, Modifier.clickable(onClick = onClick), detail = {
        val preview = when {
            last == null -> "No messages yet"
            last.sender == state.account -> "You: ${last.text}"
            else -> last.text
        }
        Text(
            preview, maxLines = 1, overflow = TextOverflow.Ellipsis, style = MaterialTheme.typography.bodyMedium,
            color = if (unread > 0) Ink else Muted, fontWeight = if (unread > 0) FontWeight.Medium else null,
        )
    }) {
        Column(horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(4.dp)) {
            if (last != null) Text(listTime(last.sentAtSeconds), color = Muted, style = MaterialTheme.typography.bodySmall)
            if (unread > 0) Badge(
                Modifier.semantics { contentDescription = "$unread unread" }, containerColor = Accent, contentColor = Light,
            ) { Text("$unread") }
        }
    }
}

/** Time for today's messages, the day for anything older. */
@Composable
private fun listTime(seconds: Long): String {
    val ms = seconds * MS_PER_SECOND
    val format = if (DateUtils.isToday(ms)) DateUtils.FORMAT_SHOW_TIME else DateUtils.FORMAT_SHOW_DATE or DateUtils.FORMAT_ABBREV_ALL
    return DateUtils.formatDateTime(LocalContext.current, ms, format)
}

@Composable
private fun People(state: ChatState, modifier: Modifier, onOpen: (String) -> Unit, onAdd: (Person) -> Unit) {
    var query by rememberSaveable { mutableStateOf("") }
    val friends = state.friends.map { it.address }.toSet()
    val shown = state.users.filter { matches(query, it.name, it.address) }
    Column(modifier.fillMaxSize()) {
        Column(Modifier.padding(16.dp, 4.dp)) { Entry("Search people", query, { query = it }) }
        if (shown.isEmpty()) Text("Nobody here matches “$query”.", Modifier.padding(16.dp), color = Muted)
        LazyColumn(Modifier.fillMaxSize()) {
            items(shown, key = { it.address }) { person ->
                PersonRow(person, state, detail = {
                    val bio = state.profiles[person.address]?.bio.orEmpty()
                    if (bio.isNotEmpty()) Text(bio, maxLines = 1, overflow = TextOverflow.Ellipsis, style = MaterialTheme.typography.bodyMedium)
                    Text(shortAddress(person.address), color = Muted, fontFamily = Mono, style = MaterialTheme.typography.bodySmall)
                }) {
                    when (person.address) {
                        state.account -> Text("You", Modifier.padding(end = 12.dp), color = Muted)
                        in friends -> TextButton({ onOpen(person.address) }) { Text("Open chat") }
                        else -> TextButton({ onAdd(person) }) { Text("Add friend") }
                    }
                }
            }
        }
    }
}

@Composable
private fun PersonRow(
    person: Person, state: ChatState, modifier: Modifier = Modifier,
    detail: @Composable () -> Unit, trailing: @Composable () -> Unit,
) = Row(
    modifier.fillMaxWidth().padding(16.dp, 10.dp), Arrangement.spacedBy(14.dp), Alignment.CenterVertically,
) {
    Avatar(person.name, person.address, state.profiles[person.address]?.avatar)
    Column(Modifier.weight(1f)) {
        Text(person.name, maxLines = 1, overflow = TextOverflow.Ellipsis, style = MaterialTheme.typography.titleMedium)
        detail()
    }
    trailing()
}

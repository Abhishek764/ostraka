package io.github.abhishek764.ostraka

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.repeatOnLifecycle
import io.github.abhishek764.ostraka.ui.Gate
import io.github.abhishek764.ostraka.ui.Home
import io.github.abhishek764.ostraka.ui.OstrakaTheme

class MainActivity : ComponentActivity() {
    private val chat: ChatViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            val state by chat.state.collectAsStateWithLifecycle()
            LaunchedEffect(Unit) { repeatOnLifecycle(Lifecycle.State.STARTED) { chat.watch() } }
            // Side by side, not nested: each theme sets the status bar colour when it appears.
            if (state.screen == Screen.READY) OstrakaTheme { Home(state, chat) } else Gate(state, chat)
        }
    }
}

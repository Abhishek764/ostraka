package io.github.abhishek764.ostraka

import android.graphics.Bitmap
import android.view.WindowManager
import androidx.compose.ui.platform.ViewRootForTest
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isEnabled
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import androidx.core.view.WindowCompat
import androidx.test.platform.app.InstrumentationRegistry
import io.github.abhishek764.ostraka.data.KeystorePhraseStore
import io.github.abhishek764.ostraka.eth.HttpNode
import io.github.abhishek764.ostraka.eth.Wallet
import java.io.File
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

private const val TIMEOUT_MS = 40_000L
private const val ONE_ETH = "0xde0b6b3a7640000"
private val ADDRESS = Regex("0x[0-9a-fA-F]{40}")

/**
 * Drives the real app against a local Hardhat chain that already has Bo on it.
 * `scripts/mobileTestChain.js` sets up that chain.
 */
@OptIn(ExperimentalTestApi::class)
class ChatFlowTest {
    @get:Rule val app = createAndroidComposeRule<MainActivity>()
    private val instrumentation = InstrumentationRegistry.getInstrumentation()

    @Test fun fromAnEmptyPhoneToAConversation() {
        waitFor(hasText("Create a wallet"))
        keepScreenshot("0-start")
        tap("Create a wallet")

        val shownAddress = SemanticsMatcher("shows an address") { node ->
            node.config.getOrNull(SemanticsProperties.Text).orEmpty().any { ADDRESS.matches(it.text) }
        }
        waitFor(shownAddress)
        keepScreenshot("1-fund")
        val address = app.onNode(shownAddress).fetchSemanticsNode().config[SemanticsProperties.Text].first().text
        runBlocking { HttpNode(BuildConfig.RPC_URL).request("hardhat_setBalance", listOf(address, ONE_ETH)) }

        type("Your name", "Ada")
        tap("Create account")
        // What turning the phone does. The account must still open once it is made.
        app.activityRule.scenario.recreate()
        tap("Find people")
        waitFor(hasText("Bo"))
        app.runOnUiThread {
            val bars = WindowCompat.getInsetsController(app.activity.window, app.activity.window.decorView)
            assertTrue("The clock is white on a light screen", bars.isAppearanceLightStatusBars)
        }
        keepScreenshot("2-people")
        tap("Add friend")
        waitFor(hasText("Add a friend"))
        // The sheet has the second button with this label.
        app.onAllNodes(hasText("Add friend") and hasClickAction())[1].performClick()
        tap("Open chat")

        type("Write a public message", "Hello from Android")
        app.onNode(hasContentDescription("Send") and hasClickAction()).performClick()
        waitFor(hasText("Hello from Android"))
        // Bo answers every message, which proves that news reaches an open chat.
        waitFor(hasText("Got it: Hello from Android"))
        app.waitUntilDoesNotExist(hasText("Waiting for a block…"), TIMEOUT_MS)
        keepScreenshot("3-chat")

        app.onNode(hasContentDescription("Back to all chats")).performClick()
        waitFor(hasContentDescription("Your account"))
        tap("Chats")
        waitFor(hasText("Got it: Hello from Android"))
        keepScreenshot("4-chats")

        app.onNode(hasContentDescription("Your account")).performClick()
        tap("Edit profile")
        waitFor(hasContentDescription("Jar"))
        app.onNode(hasContentDescription("Jar")).performClick()
        keepScreenshot("5-profile")
        app.onNode(hasText("Save profile")).performScrollTo().performClick()
        waitFor(hasText("Your address"))
        keepScreenshot("6-account")

        assertFalse("Screenshots are blocked before there is anything to hide", isTopWindowSecure())
        app.onNode(hasText("Show recovery phrase")).performScrollTo().performClick()
        waitFor(hasText("Hide recovery phrase"))
        assertTrue("A screenshot would show the recovery phrase", isTopWindowSecure())
        app.onNode(hasText("Hide recovery phrase")).performScrollTo().performClick()
        waitFor(hasText("Show recovery phrase"))
        assertFalse("Screenshots stay blocked", isTopWindowSecure())

        // A fresh reader finds the same wallet, as the app does after a restart.
        val saved = KeystorePhraseStore(instrumentation.targetContext).read()!!
        assertEquals(address, Wallet.restore(saved)?.address)
    }

    /** Whether Android keeps the window that shows the account sheet out of screenshots. */
    private fun isTopWindowSecure(): Boolean {
        val sheet = app.onNode(hasText("Your address")).fetchSemanticsNode().root as ViewRootForTest
        return app.runOnUiThread<Boolean> {
            val window = sheet.view.rootView.layoutParams as WindowManager.LayoutParams
            window.flags and WindowManager.LayoutParams.FLAG_SECURE != 0
        }
    }

    private fun waitFor(matcher: SemanticsMatcher) = app.waitUntilAtLeastOneExists(matcher, TIMEOUT_MS)

    private fun tap(label: String) {
        val button = hasText(label) and hasClickAction() and isEnabled()
        waitFor(button)
        app.onAllNodes(button)[0].performClick()
    }

    private fun type(label: String, text: String) {
        val field = hasText(label) and hasSetTextAction() and isEnabled()
        waitFor(field)
        app.onNode(field).performTextInput(text)
    }

    private fun keepScreenshot(name: String) {
        app.waitForIdle()
        val folder = File(instrumentation.targetContext.getExternalFilesDir(null), "shots").apply { mkdirs() }
        File(folder, "$name.png").outputStream().use {
            instrumentation.uiAutomation.takeScreenshot().compress(Bitmap.CompressFormat.PNG, 100, it)
        }
    }
}

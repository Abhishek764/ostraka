package io.github.abhishek764.ostraka.ui

import android.content.ClipData
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.addPathNodes
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.ClipEntry
import androidx.compose.ui.platform.LocalClipboard
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private const val COPIED_MS = 2_000L
private const val DRAWING_GRID = 256f

private fun drawing(path: String) = ImageVector.Builder(
    defaultWidth = 24.dp, defaultHeight = 24.dp, viewportWidth = DRAWING_GRID, viewportHeight = DRAWING_GRID,
).addPath(addPathNodes(path), fill = SolidColor(Color.Black)).build()

private val icons = ICON_PATHS.mapValues { (_, path) -> drawing(path) }
private val designs = DESIGNS.map { (_, path) -> drawing(path) }

@Composable
fun Glyph(name: String, label: String? = null, size: Dp = 22.dp) =
    Icon(icons.getValue(name), label, Modifier.size(size))

/** The tint comes from the address, so two people with one name still look different. */
private fun tintFor(address: String) = Tints[(address.drop(2).take(8).toLong(16) % Tints.size).toInt()]

@Composable
fun Avatar(name: String, address: String, avatar: ByteArray?, size: Dp = 46.dp) {
    val picture = remember(avatar) { avatar?.let(::pictureOf)?.asImageBitmap() }
    val design = avatar?.let(::designOf)
    Box(
        Modifier.size(size).clip(RoundedCornerShape(size / 4.4f)).background(tintFor(address)).clearAndSetSemantics {},
        contentAlignment = Alignment.Center,
    ) {
        when {
            picture != null -> Image(picture, null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
            design != null -> DesignMark(design, size * 0.6f)
            else -> Text(firstLetter(name), color = Ink, fontSize = (size.value * 0.44f).sp, fontWeight = FontWeight.SemiBold)
        }
    }
}

@Composable
fun DesignMark(design: Int, size: Dp) = Icon(designs[design], null, Modifier.size(size), tint = Ink)

fun firstLetter(name: String): String {
    val trimmed = name.trim()
    return if (trimmed.isEmpty()) "?" else String(Character.toChars(trimmed.codePointAt(0))).uppercase()
}

@Composable
fun PrimaryButton(text: String, enabled: Boolean = true, modifier: Modifier = Modifier, onClick: () -> Unit) = Button(
    onClick, modifier.fillMaxWidth().heightIn(min = 52.dp), enabled, shape = MaterialTheme.shapes.medium,
) { Text(text) }

@Composable
fun PlainButton(
    text: String, enabled: Boolean = true, modifier: Modifier = Modifier.fillMaxWidth(), onClick: () -> Unit,
) = OutlinedButton(onClick, modifier.heightIn(min = 48.dp), enabled, shape = MaterialTheme.shapes.medium) {
    Text(text, color = if (enabled) MaterialTheme.colorScheme.onSurface else LocalContentColor.current)
}

@Composable
fun Entry(
    label: String, value: String, onChange: (String) -> Unit, enabled: Boolean = true, help: String = "",
    error: String = "", singleLine: Boolean = true, keyboard: KeyboardOptions = KeyboardOptions.Default,
) = OutlinedTextField(
    value, onChange, Modifier.fillMaxWidth(), enabled,
    label = { Text(label) }, isError = error.isNotEmpty(), singleLine = singleLine, keyboardOptions = keyboard,
    supportingText = (error.ifEmpty { help }).takeIf { it.isNotEmpty() }?.let { { Text(it) } },
    shape = MaterialTheme.shapes.medium,
)

@Composable
fun CopyableAddress(address: String) = Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
    Address(address)
    val clipboard = LocalClipboard.current
    val scope = rememberCoroutineScope()
    var isCopied by remember { mutableStateOf(false) }
    LaunchedEffect(isCopied) {
        if (isCopied) {
            delay(COPIED_MS)
            isCopied = false
        }
    }
    IconButton({
        scope.launch {
            clipboard.setClipEntry(ClipEntry(ClipData.newPlainText("Address", address)))
            isCopied = true
        }
    }) { Glyph(if (isCopied) "check" else "copy", if (isCopied) "Address copied" else "Copy address") }
}

@Composable
private fun RowScope.Address(address: String) =
    Text(address, Modifier.weight(1f), fontFamily = Mono, style = MaterialTheme.typography.bodyMedium)

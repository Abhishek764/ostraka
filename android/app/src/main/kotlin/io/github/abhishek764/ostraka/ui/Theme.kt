package io.github.abhishek764.ostraka.ui

import android.app.Activity
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.SideEffect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import androidx.core.view.WindowCompat
import io.github.abhishek764.ostraka.R

val Paper = Color(0xFFFAF7EF)
val PaperGreen = Color(0xFFE9F8EF)
val Ink = Color(0xFF0C1C16)
val Muted = Color(0xFF54655D)
val Rule = Color(0xFFCBD6C9)
val Accent = Color(0xFF007948)
val AccentSoft = Color(0xFFA9E8C6)
val Light = Color(0xFFFFFDF1)
val Tints = listOf(0xFFEEC1BF, 0xFFF2CFAF, 0xFFEEE4B4, 0xFFA8E2C2, 0xFFB1DDE6, 0xFFBFCAE9, 0xFFDAC1DE).map(::Color)

private val AppColors = lightColorScheme(
    primary = Accent, onPrimary = Color(0xFFF8FDFA), primaryContainer = AccentSoft, onPrimaryContainer = Ink,
    secondaryContainer = AccentSoft, onSecondaryContainer = Ink,
    background = Paper, onBackground = Ink, surface = Paper, onSurface = Ink, onSurfaceVariant = Muted,
    surfaceContainer = Paper, surfaceContainerLow = Paper, surfaceContainerHigh = PaperGreen,
    surfaceContainerHighest = PaperGreen, outline = Muted, outlineVariant = Rule, error = Color(0xFFBE2323),
)

/** The dark green ground of the first screens. */
private val FieldColors = lightColorScheme(
    primary = Color(0xFFE68A58), onPrimary = Ink,
    background = Color(0xFF053122), onBackground = Color(0xFFF6F2E3),
    surface = Color(0xFF053122), onSurface = Color(0xFFF6F2E3), onSurfaceVariant = Color(0xFFC4D7C7),
    outline = Color(0xFFC4D7C7), outlineVariant = Color(0xFF2E5746), error = Color(0xFFFBA587),
)

@OptIn(ExperimentalTextApi::class)
private fun grotesk(weight: FontWeight) =
    Font(R.font.hanken_grotesk, weight, variationSettings = FontVariation.Settings(FontVariation.weight(weight.weight)))

private val Grotesk = FontFamily(
    grotesk(FontWeight.Normal), grotesk(FontWeight.Medium), grotesk(FontWeight.SemiBold), grotesk(FontWeight.Bold),
)
val Mono = FontFamily(Font(R.font.dm_mono))

private fun style(size: Int, line: Int, weight: FontWeight = FontWeight.Normal) =
    TextStyle(fontFamily = Grotesk, fontSize = size.sp, lineHeight = line.sp, fontWeight = weight)

private val Type = Typography(
    displaySmall = style(42, 42, FontWeight.Bold), headlineSmall = style(24, 30, FontWeight.Bold),
    titleLarge = style(21, 28, FontWeight.SemiBold), titleMedium = style(17, 24, FontWeight.SemiBold),
    bodyLarge = style(17, 25), bodyMedium = style(15, 21), bodySmall = style(13, 18),
    labelLarge = style(16, 20, FontWeight.Medium), labelMedium = style(13, 16, FontWeight.Medium),
    labelSmall = style(12, 16, FontWeight.Medium),
)

@Composable
private fun Theme(colors: ColorScheme, hasDarkGround: Boolean, content: @Composable () -> Unit) {
    val view = LocalView.current
    SideEffect {
        // Keeps the clock and the battery readable.
        (view.context as? Activity)?.window?.let {
            WindowCompat.getInsetsController(it, view).isAppearanceLightStatusBars = !hasDarkGround
            WindowCompat.getInsetsController(it, view).isAppearanceLightNavigationBars = !hasDarkGround
        }
    }
    MaterialTheme(colors, typography = Type, content = content)
}

@Composable
fun OstrakaTheme(content: @Composable () -> Unit) = Theme(AppColors, hasDarkGround = false, content)

@Composable
fun FieldTheme(content: @Composable () -> Unit) = Theme(FieldColors, hasDarkGround = true, content)

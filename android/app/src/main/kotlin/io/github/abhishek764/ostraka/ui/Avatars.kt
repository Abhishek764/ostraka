package io.github.abhishek764.ostraka.ui

import android.content.ContentResolver
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ImageDecoder
import android.graphics.Paint
import android.graphics.Rect
import android.net.Uri
import java.io.ByteArrayOutputStream
import kotlin.math.max

/** The contract refuses anything bigger. */
private const val MAX_AVATAR_BYTES = 4096
private const val PICTURE_SIZE = 96
private const val WORKING_SIZE = 384
private const val MAX_SHOWN_SIZE = 1024
private val QUALITIES = listOf(75, 55, 35, 20)
private val PICTURE_TYPES = setOf("image/webp", "image/jpeg", "image/png")

/** The number of a ready-made design, if that is what the chain stores. */
fun designOf(avatar: ByteArray): Int? = avatar.singleOrNull()?.toInt()?.takeIf { it in DESIGNS.indices }

/**
 * The stored picture, or null. Anyone can store anything, so this checks the size first:
 * a small file can claim to be a picture that would fill the phone's memory.
 */
fun pictureOf(avatar: ByteArray): Bitmap? {
    if (avatar.size <= 1) return null
    val header = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeByteArray(avatar, 0, avatar.size, header)
    val isSafe = header.outMimeType in PICTURE_TYPES && max(header.outWidth, header.outHeight) in 1..MAX_SHOWN_SIZE
    return if (isSafe) BitmapFactory.decodeByteArray(avatar, 0, avatar.size) else null
}

/** Crops and shrinks a picture until the contract accepts it. Redrawing also drops its location data. */
fun pictureToAvatar(resolver: ContentResolver, uri: Uri): ByteArray {
    val picture = ImageDecoder.decodeBitmap(ImageDecoder.createSource(resolver, uri)) { decoder, info, _ ->
        decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
        val longest = max(info.size.width, info.size.height)
        if (longest > WORKING_SIZE) {
            val scale = WORKING_SIZE.toFloat() / longest
            decoder.setTargetSize(
                max(1, (info.size.width * scale).toInt()), max(1, (info.size.height * scale).toInt()),
            )
        }
    }
    val square = drawSquare(picture)
    for (quality in QUALITIES) {
        val bytes = ByteArrayOutputStream().also { square.compress(Bitmap.CompressFormat.JPEG, quality, it) }.toByteArray()
        if (bytes.size <= MAX_AVATAR_BYTES) return bytes
    }
    throw IllegalArgumentException("That picture is too detailed to store. Try a simpler one.")
}

private fun drawSquare(picture: Bitmap): Bitmap {
    val side = minOf(picture.width, picture.height)
    val left = (picture.width - side) / 2
    val top = (picture.height - side) / 2
    return Bitmap.createBitmap(PICTURE_SIZE, PICTURE_SIZE, Bitmap.Config.ARGB_8888).also {
        val canvas = Canvas(it)
        canvas.drawColor(Color.WHITE)
        canvas.drawBitmap(
            picture, Rect(left, top, left + side, top + side), Rect(0, 0, PICTURE_SIZE, PICTURE_SIZE),
            Paint(Paint.FILTER_BITMAP_FLAG),
        )
    }
}

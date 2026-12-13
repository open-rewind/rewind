// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
package io.github.openrewind

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import android.text.StaticLayout
import android.text.TextPaint
import android.text.TextUtils

internal class LyricCard(
    private val title: String,
    private val artist: String,
    private val lyrics: String,
    private val start: String,
    private val end: String,
) {
    private fun label(text: String, width: Int, size: Float, secondary: Boolean = false): StaticLayout {
        val paint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            textSize = size
            color = if (secondary) 0xccffffff.toInt() else Color.WHITE
            typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
        }
        return StaticLayout.Builder.obtain(text, 0, text.length, paint, width)
            .setMaxLines(1).setEllipsize(TextUtils.TruncateAt.END).setIncludePad(false).build()
    }

    fun draw(cover: Bitmap?): Bitmap {
        require(lyrics.isNotBlank() && lyrics.codePointCount(0, lyrics.length) <= 150)
        val paint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            textSize = 60f
            color = Color.WHITE
            typeface = Typeface.DEFAULT_BOLD
        }
        val body = StaticLayout.Builder.obtain(lyrics, 0, lyrics.length, paint, 912)
            .setLineSpacing(16f, 1f).build()
        val height = 332 + body.height + 112
        val bitmap = Bitmap.createBitmap(1080, height, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)
        canvas.drawPaint(Paint().apply {
            shader = LinearGradient(0f, 0f, 1080f, height.toFloat(),
                Color.parseColor(start), Color.parseColor(end), Shader.TileMode.CLAMP)
        })
        if (cover != null) {
            val rect = RectF(84f, 84f, 244f, 244f)
            val x = (cover.width - cover.height).coerceAtLeast(0) / 2
            val y = (cover.height - cover.width).coerceAtLeast(0) / 2
            canvas.save()
            canvas.clipPath(Path().apply { addRoundRect(rect, 22f, 22f, Path.Direction.CW) })
            canvas.drawBitmap(cover, Rect(x, y, cover.width - x, cover.height - y), rect, Paint(Paint.FILTER_BITMAP_FLAG))
            canvas.restore()
        }
        val left = if (cover == null) 84 else 280
        val width = 996 - left
        canvas.save()
        canvas.translate(left.toFloat(), if (artist.isEmpty()) 132f else 101f)
        label(title, width, 48f).draw(canvas)
        canvas.translate(0f, 70f)
        label(artist, width, 38f, true).draw(canvas)
        canvas.restore()
        canvas.translate(84f, 332f)
        body.draw(canvas)
        return bitmap
    }
}

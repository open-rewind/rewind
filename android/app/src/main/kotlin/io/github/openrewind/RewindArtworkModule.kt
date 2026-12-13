// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
package io.github.openrewind

import android.content.ClipData
import android.content.Intent
import android.graphics.Bitmap
import android.net.Uri
import androidx.core.content.FileProvider
import androidx.palette.graphics.Palette
import com.facebook.datasource.DataSources
import com.facebook.drawee.backends.pipeline.Fresco
import com.facebook.imagepipeline.common.ResizeOptions
import com.facebook.imagepipeline.image.CloseableBitmap
import com.facebook.imagepipeline.request.ImageRequest
import com.facebook.imagepipeline.request.ImageRequestBuilder
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.io.File
import java.util.Locale
import java.util.concurrent.TimeUnit

class RewindArtworkModule(context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    private val tasks = RewindTaskQueue()

    override fun getName() = "RewindArtwork"

    private fun <T> withCover(source: String, size: Int, render: (Bitmap) -> T): T? {
        val uri = Uri.parse(source)
        val level = when (uri.scheme) {
            "http", "https" -> ImageRequest.RequestLevel.DISK_CACHE
            "content", "file", "data" -> ImageRequest.RequestLevel.FULL_FETCH
            else -> return null
        }
        val request = ImageRequestBuilder.newBuilderWithSource(uri)
            .setResizeOptions(ResizeOptions(size, size))
            .setLowestPermittedRequestLevel(level)
            .build()
        val image = Fresco.getImagePipeline().fetchDecodedImage(request, this)
        return try {
            DataSources.waitForFinalResult(image, 3, TimeUnit.SECONDS)?.use { reference ->
                val bitmap = (reference.get() as? CloseableBitmap)?.underlyingBitmap ?: return@use null
                render(bitmap)
            }
        } finally {
            image.close()
        }
    }

    @ReactMethod
    fun colors(source: String, promise: Promise) = tasks.execute(promise, "E_ARTWORK_COLOR", "读取封面颜色失败") {
        withCover(source, 96) { bitmap ->
            val palette = Palette.from(bitmap).maximumColorCount(12).resizeBitmapArea(96 * 96).generate()
            val swatches = (listOfNotNull(palette.mutedSwatch, palette.vibrantSwatch,
                palette.darkVibrantSwatch, palette.dominantSwatch) +
                palette.swatches.sortedByDescending { it.population })
                .distinctBy { it.rgb }.take(4)
            Arguments.createArray().apply {
                swatches.forEach { pushString(String.format(Locale.ROOT, "#%06x", it.rgb and 0xffffff)) }
            }
        }
    }

    private val directory get() = File(reactApplicationContext.cacheDir, "lyric-cards")

    @ReactMethod
    fun createLyricCard(title: String, artist: String, lyrics: String, source: String?,
                        start: String, end: String, promise: Promise) =
        tasks.execute(promise, "E_LYRIC_CARD", "生成歌词图片失败") {
            val card = LyricCard(title, artist, lyrics, start, end)
            val image = if (source == null) card.draw(null)
                else requireNotNull(withCover(source, 180, card::draw))
            try {
                val folder = directory
                check(folder.isDirectory || folder.mkdirs())
                val expired = System.currentTimeMillis() - TimeUnit.DAYS.toMillis(1)
                folder.listFiles()?.filter { it.lastModified() < expired }?.forEach { it.delete() }
                val file = File.createTempFile("lyrics-", ".png", folder)
                file.outputStream().buffered().use { check(image.compress(Bitmap.CompressFormat.PNG, 100, it)) }
                file.name
            } finally {
                image.recycle()
            }
        }

    @ReactMethod
    fun shareLyricCard(name: String, promise: Promise) {
        val context = reactApplicationContext
        context.runOnUiQueueThread {
            try {
                val activity = requireNotNull(context.currentActivity)
                require(File(name).name == name && name.endsWith(".png"))
                val uri = FileProvider.getUriForFile(context, "${context.packageName}.lyrics", File(directory, name))
                val send = Intent(Intent.ACTION_SEND).apply {
                    type = "image/png"
                    clipData = ClipData.newUri(context.contentResolver, "lyrics", uri)
                    putExtra(Intent.EXTRA_STREAM, uri)
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                }
                activity.startActivity(Intent.createChooser(send, null))
                promise.resolve(null)
            } catch (error: Exception) {
                promise.reject("E_LYRIC_SHARE", "打开系统分享失败", error)
            }
        }
    }

    override fun invalidate() {
        tasks.close()
        super.invalidate()
    }
}

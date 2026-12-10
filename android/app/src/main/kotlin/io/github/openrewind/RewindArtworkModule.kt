// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
package io.github.openrewind

import android.net.Uri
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
import java.util.Locale
import java.util.concurrent.TimeUnit

class RewindArtworkModule(context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    private val tasks = RewindTaskQueue()

    override fun getName() = "RewindArtwork"

    @ReactMethod
    fun colors(source: String, promise: Promise) = tasks.execute(promise, "E_ARTWORK_COLOR", "读取封面颜色失败") {
        val uri = Uri.parse(source)
        val level = when (uri.scheme) {
            "http", "https" -> ImageRequest.RequestLevel.DISK_CACHE
            "content", "file", "data" -> ImageRequest.RequestLevel.FULL_FETCH
            else -> return@execute null
        }
        val request = ImageRequestBuilder.newBuilderWithSource(uri)
            .setResizeOptions(ResizeOptions(96, 96))
            .setLowestPermittedRequestLevel(level)
            .build()
        val image = Fresco.getImagePipeline().fetchDecodedImage(request, this)
        try {
            DataSources.waitForFinalResult(image, 3, TimeUnit.SECONDS)?.use { reference ->
                val bitmap = (reference.get() as? CloseableBitmap)?.underlyingBitmap ?: return@use null
                val palette = Palette.from(bitmap).maximumColorCount(12).resizeBitmapArea(96 * 96).generate()
                val swatches = (listOfNotNull(palette.mutedSwatch, palette.vibrantSwatch,
                    palette.darkVibrantSwatch, palette.dominantSwatch) +
                    palette.swatches.sortedByDescending { it.population })
                    .distinctBy { it.rgb }.take(4)
                Arguments.createArray().apply {
                    swatches.forEach { pushString(String.format(Locale.ROOT, "#%06x", it.rgb and 0xffffff)) }
                }
            }
        } finally {
            image.close()
        }
    }

    override fun invalidate() {
        tasks.close()
        super.invalidate()
    }
}

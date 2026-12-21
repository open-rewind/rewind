// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
package io.github.openrewind

import android.media.session.PlaybackState
import android.os.Build
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import io.github.proify.lyricon.lyric.model.Song
import io.github.proify.lyricon.provider.LyriconFactory
import io.github.proify.lyricon.provider.LyriconProvider
import kotlinx.serialization.json.Json

internal class LyriconModule(context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    private var provider: LyriconProvider? = null
    private var closed = false
    override fun getName() = "RewindLyricon"
    override fun getConstants() = mapOf<String, Any>("supported" to (Build.VERSION.SDK_INT >= 27))

    // 原生模块线程串行更新词幕。系统中心根据时间戳推算后台进度。
    @ReactMethod
    @Synchronized
    fun sync(song: String?, playing: Boolean, position: Double, translation: Boolean, promise: Promise) {
        try {
            check(!closed && Build.VERSION.SDK_INT >= 27)
            val update = song?.let { Json.decodeFromString(Song.serializer(), it) }
            val output = provider ?: LyriconFactory.createProvider(reactApplicationContext).also {
                provider = it
                it.register()
            }
            val player = output.player
            if (update != null) {
                player.setSong(update)
                player.setDisplayRoma(true)
            }
            player.setDisplayTranslation(translation)
            val state = if (playing) PlaybackState.STATE_PLAYING else PlaybackState.STATE_PAUSED
            player.setPlaybackState(PlaybackState.Builder()
                .setState(state, position.toLong().coerceAtLeast(0), if (playing) 1f else 0f)
                .build())
            promise.resolve(null)
        } catch (error: Exception) {
            promise.reject("E_LYRICON", "词幕同步失败", error)
        }
    }

    @ReactMethod
    @Synchronized
    fun stop() {
        provider?.destroy()
        provider = null
    }

    @Synchronized
    override fun invalidate() {
        closed = true
        stop()
        super.invalidate()
    }
}

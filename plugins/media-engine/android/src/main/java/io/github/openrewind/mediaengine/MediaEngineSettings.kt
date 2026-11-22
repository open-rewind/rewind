// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
package io.github.openrewind.mediaengine

import android.content.Context
import android.content.SharedPreferences
import androidx.media3.common.Player

object MediaEngineSettings {
    private const val NAME = "openrewind.media-engine"
    @Volatile var audioSessionId: Int? = null
        internal set

    fun preferences(context: Context): SharedPreferences = context.getSharedPreferences(NAME, Context.MODE_PRIVATE)

    fun setAudioFocus(context: Context, enabled: Boolean) {
        check(preferences(context).edit().putBoolean("audioFocus", enabled).commit()) { "音频焦点设置保存失败" }
    }

    fun setControl(context: Context, name: String, enabled: Boolean) {
        require(name in commands) { "未知通知控制：$name" }
        check(preferences(context).edit().putBoolean("control.$name", enabled).commit()) { "通知设置保存失败" }
    }

    private val commands = mapOf(
        "previousTrack" to listOf(Player.COMMAND_SEEK_TO_PREVIOUS, Player.COMMAND_SEEK_TO_PREVIOUS_MEDIA_ITEM),
        "nextTrack" to listOf(Player.COMMAND_SEEK_TO_NEXT, Player.COMMAND_SEEK_TO_NEXT_MEDIA_ITEM),
        "playPause" to listOf(Player.COMMAND_PLAY_PAUSE),
        "stop" to listOf(Player.COMMAND_STOP),
        "seek" to listOf(Player.COMMAND_SEEK_IN_CURRENT_MEDIA_ITEM),
    )

    fun notificationCommands(context: Context, available: Player.Commands): Player.Commands {
        val preferences = preferences(context)
        val result = available.buildUpon()
        for ((name, controls) in commands) {
            if (!preferences.getBoolean("control.$name", true)) controls.forEach(result::remove)
        }
        return result.build()
    }
}

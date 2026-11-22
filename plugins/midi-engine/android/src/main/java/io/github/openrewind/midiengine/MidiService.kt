// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
package io.github.openrewind.midiengine

import android.os.Bundle
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.ForwardingPlayer
import androidx.media3.common.MediaItem
import androidx.media3.common.Player
import androidx.media3.exoplayer.DefaultRenderersFactory
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.session.MediaSession
import androidx.media3.session.MediaSessionService
import androidx.media3.session.SessionCommand
import androidx.media3.session.SessionCommands
import com.google.common.util.concurrent.Futures
import com.google.common.util.concurrent.ListenableFuture

@androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)
class MidiService : MediaSessionService() {
    private lateinit var session: MediaSession
    private val host = "io.github.openrewind"
    private var owner: String? = null

    override fun onCreate() {
        super.onCreate()
        val renderers = DefaultRenderersFactory(this)
            .setExtensionRendererMode(DefaultRenderersFactory.EXTENSION_RENDERER_MODE_ON)
        val player = ExoPlayer.Builder(this, renderers)
            .setMediaSourceFactory(DefaultMediaSourceFactory(this)).build().apply {
            setAudioAttributes(AudioAttributes.DEFAULT, true)
            setHandleAudioBecomingNoisy(true)
            setWakeMode(C.WAKE_MODE_LOCAL)
        }
        val controls = object : ForwardingPlayer(player) {
            override fun getAvailableCommands(): Player.Commands = super.getAvailableCommands().buildUpon()
                .addAll(Player.COMMAND_SEEK_TO_NEXT, Player.COMMAND_SEEK_TO_PREVIOUS,
                    Player.COMMAND_SEEK_TO_NEXT_MEDIA_ITEM, Player.COMMAND_SEEK_TO_PREVIOUS_MEDIA_ITEM).build()
            override fun isCommandAvailable(command: Int) = availableCommands.contains(command)
            override fun seekToNext() = step("nextTrack")
            override fun seekToNextMediaItem() = step("nextTrack")
            override fun seekToPrevious() = step("previousTrack")
            override fun seekToPreviousMediaItem() = step("previousTrack")
        }
        session = MediaSession.Builder(this, controls).setCallback(object : MediaSession.Callback {
            override fun onConnect(session: MediaSession, controller: MediaSession.ControllerInfo): MediaSession.ConnectionResult {
                if (controller.packageName != host) return super.onConnect(session,controller)
                controller.connectionHints.getString("openrewind.sessionId")?.let { nextOwner ->
                    owner = nextOwner
                    // 旧连接的断开可能晚到；先撤回其命令，系统通知控制器不携带会话标识。
                    for (previous in session.connectedControllers) {
                        val previousOwner = previous.connectionHints.getString("openrewind.sessionId")
                        if (previous.packageName == host && previousOwner != null && previousOwner != nextOwner)
                            session.setAvailableCommands(previous, SessionCommands.EMPTY, Player.Commands.EMPTY)
                    }
                }
                return MediaSession.ConnectionResult.AcceptedResultBuilder(session,controller)
                    .setAvailablePlayerCommands(MediaSession.ConnectionResult.DEFAULT_PLAYER_COMMANDS)
                    .setSessionExtras(Bundle().apply { putBoolean("io.github.openrewind.engine.fileReference", true) })
                    .build()
            }
            override fun onAddMediaItems(session: MediaSession, controller: MediaSession.ControllerInfo,
                mediaItems: List<MediaItem>): ListenableFuture<List<MediaItem>> {
                if (controller.packageName != host || controller.connectionHints.getString("openrewind.sessionId") != owner)
                    return Futures.immediateFailedFuture(SecurityException("播放会话已改变"))
                return try {
                    val items = mediaItems.map { item ->
                        val uri = requireNotNull(item.requestMetadata.mediaUri)
                        require(uri.scheme == "content") { "MIDI 引擎需要可读取的内容 URI" }
                        android.util.Log.i("RewindEngine", "已接收曲目标识和会话读权")
                        item.buildUpon().setUri(uri).build()
                    }
                    Futures.immediateFuture(items)
                } catch (error: IllegalArgumentException) {
                    Futures.immediateFailedFuture(error)
                }
            }
            override fun onDisconnected(session: MediaSession, controller: MediaSession.ControllerInfo) {
                if (controller.packageName == host && owner != null && controller.connectionHints.getString("openrewind.sessionId") == owner) {
                    owner = null
                    player.stop()
                    player.clearMediaItems()
                    stopSelf()
                }
            }
        }).build()
    }
    private fun step(action: String) {
        val controller = session.connectedControllers.firstOrNull {
            it.packageName == host && it.connectionHints.getString("openrewind.sessionId") == owner
        } ?: return
        session.sendCustomCommand(controller, SessionCommand("io.github.openrewind.$action", Bundle.EMPTY), Bundle.EMPTY)
    }
    override fun onGetSession(controllerInfo: MediaSession.ControllerInfo): MediaSession? =
        session.takeIf { controllerInfo.packageName == host || controllerInfo.isTrusted ||
            controllerInfo.packageName == packageName }

    override fun onDestroy() {
        session.player.release()
        session.release()
        super.onDestroy()
    }
}

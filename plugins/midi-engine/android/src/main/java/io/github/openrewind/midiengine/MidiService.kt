// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
package io.github.openrewind.midiengine

import android.net.Uri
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
import com.google.common.util.concurrent.Futures
import com.google.common.util.concurrent.ListenableFuture

@androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)
class MidiService : MediaSessionService() {
    private lateinit var session: MediaSession
    private val host = "io.github.openrewind"
    private val trackReference = Regex("rewind-track:[0-9a-f]{64}")

    override fun onCreate() {
        super.onCreate()
        val renderers = DefaultRenderersFactory(this)
            .setExtensionRendererMode(DefaultRenderersFactory.EXTENSION_RENDERER_MODE_ON)
        val player = ExoPlayer.Builder(this, renderers)
            .setMediaSourceFactory(DefaultMediaSourceFactory { CurrentAudio(contentResolver) }).build().apply {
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
                return MediaSession.ConnectionResult.AcceptedResultBuilder(session,controller)
                    .setAvailablePlayerCommands(MediaSession.ConnectionResult.DEFAULT_PLAYER_COMMANDS)
                    .setSessionExtras(Bundle().apply { putBoolean("io.github.openrewind.engine.fileReference", true) })
                    .build()
            }
            override fun onAddMediaItems(session: MediaSession, controller: MediaSession.ControllerInfo,
                mediaItems: List<MediaItem>): ListenableFuture<List<MediaItem>> {
                if (controller.packageName != host) return Futures.immediateFailedFuture(SecurityException("仅宿主可选曲"))
                return try {
                    val items = mediaItems.map { item ->
                        val fileReference = item.mediaId.matches(trackReference)
                        val uri = if (fileReference) requireNotNull(item.requestMetadata.mediaUri) else Uri.parse(item.mediaId)
                        require(uri.scheme == "content" && uri.authority == "$host.engine-audio" && uri.pathSegments.size == 1)
                        if (fileReference) android.util.Log.i("RewindEngine", "已接收文件曲目标识和临时读权")
                        item.buildUpon().setUri(uri).build()
                    }
                    Futures.immediateFuture(items)
                } catch (error: IllegalArgumentException) {
                    Futures.immediateFailedFuture(error)
                }
            }
            override fun onDisconnected(session: MediaSession, controller: MediaSession.ControllerInfo) {
                if (controller.packageName == host) {
                    player.stop()
                    player.clearMediaItems()
                    stopSelf()
                }
            }
        }).build()
    }
    private fun step(action: String) {
        val controller = session.connectedControllers.firstOrNull { it.packageName == host } ?: return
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

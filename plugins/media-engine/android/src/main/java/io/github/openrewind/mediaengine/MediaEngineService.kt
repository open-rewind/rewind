// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
package io.github.openrewind.mediaengine

import android.app.PendingIntent
import android.os.Bundle
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.ForwardingPlayer
import androidx.media3.common.MediaItem
import androidx.media3.common.Player
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.session.MediaSession
import androidx.media3.session.MediaSessionService
import androidx.media3.session.SessionCommand
import androidx.media3.session.SessionCommands
import com.google.common.util.concurrent.Futures
import com.google.common.util.concurrent.ListenableFuture

@androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)
class MediaEngineService : MediaSessionService() {
    private lateinit var session: MediaSession
    private var owner: String? = null

    override fun onCreate() {
        super.onCreate()
        val player = ExoPlayer.Builder(this).build().apply {
            setAudioAttributes(AudioAttributes.Builder().setUsage(C.USAGE_MEDIA).setContentType(C.AUDIO_CONTENT_TYPE_MUSIC).build(), true)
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
        val builder = MediaSession.Builder(this, controls).setCallback(object : MediaSession.Callback {
            override fun onConnect(session: MediaSession, controller: MediaSession.ControllerInfo): MediaSession.ConnectionResult {
                if (controller.packageName == packageName) controller.connectionHints.getString("openrewind.sessionId")?.let { nextOwner ->
                    owner = nextOwner
                    // 旧连接的断开可能晚到；先撤回其命令，系统通知控制器不携带会话标识。
                    for (previous in session.connectedControllers) {
                        val previousOwner = previous.connectionHints.getString("openrewind.sessionId")
                        if (previous.packageName == packageName && previousOwner != null && previousOwner != nextOwner)
                            session.setAvailableCommands(previous, SessionCommands.EMPTY, Player.Commands.EMPTY)
                    }
                }
                return super.onConnect(session, controller)
            }

            override fun onAddMediaItems(session: MediaSession, controller: MediaSession.ControllerInfo,
                mediaItems: List<MediaItem>): ListenableFuture<List<MediaItem>> {
                if (controller.packageName != packageName || controller.connectionHints.getString("openrewind.sessionId") != owner)
                    return Futures.immediateFailedFuture(IllegalStateException("播放会话已改变"))
                return try {
                    Futures.immediateFuture(mediaItems.map { item ->
                        item.buildUpon().setUri(requireNotNull(item.requestMetadata.mediaUri)).build()
                    })
                } catch (error: Exception) { Futures.immediateFailedFuture(error) }
            }

            override fun onDisconnected(session: MediaSession, controller: MediaSession.ControllerInfo) {
                if (controller.packageName == packageName && owner != null && controller.connectionHints.getString("openrewind.sessionId") == owner) {
                    owner = null
                    player.stop()
                    player.clearMediaItems()
                    stopSelf()
                }
            }
        })
        packageManager.getLaunchIntentForPackage(packageName)?.let { intent ->
            builder.setSessionActivity(PendingIntent.getActivity(this, 0, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
        }
        session = builder.build()
    }

    private fun step(action: String) {
        val controller = session.connectedControllers.firstOrNull {
            it.packageName == packageName && it.connectionHints.getString("openrewind.sessionId") == owner
        } ?: return
        session.sendCustomCommand(controller, SessionCommand("io.github.openrewind.$action", Bundle.EMPTY), Bundle.EMPTY)
    }

    override fun onGetSession(controllerInfo: MediaSession.ControllerInfo): MediaSession? =
        session.takeIf { controllerInfo.packageName == packageName || controllerInfo.isTrusted }

    override fun onDestroy() {
        session.player.release()
        session.release()
        super.onDestroy()
    }
}

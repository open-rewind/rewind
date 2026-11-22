// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
package io.github.openrewind.plugins

import android.content.ComponentName
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import androidx.core.content.ContextCompat
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.session.MediaController
import androidx.media3.session.SessionCommand
import androidx.media3.session.SessionResult
import androidx.media3.session.SessionToken
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.google.common.util.concurrent.Futures
import com.google.common.util.concurrent.ListenableFuture
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.CancellationException

@androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)
internal class PluginPlaybackModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context), LifecycleEventListener {
    override fun getName() = "RewindPlayback"
    override fun getConstants(): Map<String, Any> = mapOf("packageName" to context.packageName)
    private val main = Handler(Looper.getMainLooper())
    private var active: Session? = null
    private var foreground = true

    private class Session(val id: String, val target: ComponentName, var ready: Promise?) {
        var future: ListenableFuture<MediaController>? = null
        var controller: MediaController? = null
        var listener: Player.Listener? = null
        var prepared = false
        var started = false
        val grants = mutableListOf<Uri>()
    }

    init { context.addLifecycleEventListener(this) }

    private val progress = object : Runnable {
        override fun run() {
            val session = active ?: return
            val controller = session.controller ?: return
            if (foreground && controller.isPlaying) {
                emitState(session)
                main.postDelayed(this, 500)
            }
        }
    }

    private fun poll() {
        main.removeCallbacks(progress)
        if (foreground && active?.controller?.isPlaying == true) main.postDelayed(progress, 500)
    }

    private fun snapshot(session: Session): JSONObject {
        val controller = requireNotNull(session.controller) { "播放会话尚未连接" }
        val status = when {
            controller.playerError != null -> "error"
            controller.playbackState == Player.STATE_ENDED -> "ended"
            controller.isPlaying -> "playing"
            session.started && !controller.playWhenReady -> "paused"
            else -> "ready"
        }
        return JSONObject().put("status", status).put("positionMs", controller.currentPosition.coerceAtLeast(0))
            .apply {
                if (controller.duration >= 0) put("durationMs", controller.duration)
                controller.playerError?.let { put("error", it.message ?: "播放失败") }
            }
    }

    private fun emit(session: Session, type: String, value: String) {
        if (!context.hasActiveReactInstance()) return
        val event = Arguments.createMap().apply {
            putString("sessionId", session.id)
            putString("type", type)
            putString(if (type == "state") "snapshot" else "command", value)
        }
        context.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java).emit("rewind.playback", event)
    }

    private fun emitState(session: Session) {
        if (active === session && session.controller != null) emit(session, "state", snapshot(session).toString())
    }

    private fun close(session: Session, stop: Boolean) {
        val ownsPlayer = active === session
        if (ownsPlayer) {
            active = null
            main.removeCallbacks(progress)
        }
        session.ready?.reject("E_PLAYBACK_CANCELLED", "播放会话已取消")
        session.ready = null
        val controller = session.controller
        session.listener?.let { controller?.removeListener(it) }
        if (ownsPlayer && stop && controller?.isConnected == true) {
            controller.stop()
            controller.clearMediaItems()
        }
        session.future?.let(MediaController::releaseFuture)
        session.future = null
        session.controller = null
        for (uri in session.grants) PluginAudioProvider.revoke(context, uri)
        session.grants.clear()
    }

    private fun fail(session: Session, error: Exception) {
        if (active !== session) return
        session.ready?.reject("E_PLAYBACK", error.message, error)
        session.ready = null
        emit(session, "state", JSONObject().put("status", "error").put("positionMs", 0)
            .put("error", error.message ?: "播放服务不可用").toString())
        close(session, true)
    }

    private fun location(session: Session, source: String): Uri {
        val uri = Uri.parse(source)
        require(uri.scheme in setOf("http", "https", "content", "file")) { "播放资源地址无效" }
        if (session.target.packageName == context.packageName || uri.scheme in setOf("http", "https")) return uri
        return PluginAudioProvider.grant(context, session.target.packageName, uri).also(session.grants::add)
    }

    @ReactMethod fun prepare(sessionId: String, endpoint: String, media: String, promise: Promise) {
        main.post {
            var preparing: Session? = null
            try {
                require(sessionId.isNotBlank()) { "缺少播放会话标识" }
                val address = JSONObject(endpoint)
                val data = JSONObject(media)
                val target = ComponentName(address.getString("packageName"), address.getString("serviceName"))
                active?.let { close(it, true) }
                val session = Session(sessionId, target, promise)
                preparing = session
                active = session
                val remote = object : MediaController.Listener {
                    override fun onDisconnected(controller: MediaController) {
                        if (active === session) fail(session, IllegalStateException("播放服务已断开"))
                    }
                    override fun onCustomCommand(controller: MediaController, command: SessionCommand, args: Bundle): ListenableFuture<SessionResult> {
                        val action = command.customAction.removePrefix("io.github.openrewind.")
                        if (active === session && action in setOf("nextTrack", "previousTrack")) emit(session, "command", action)
                        return Futures.immediateFuture(SessionResult(SessionResult.RESULT_SUCCESS))
                    }
                }
                val future = MediaController.Builder(context, SessionToken(context, target))
                    .setListener(remote).setApplicationLooper(Looper.getMainLooper())
                    .setConnectionHints(Bundle().apply { putString("openrewind.sessionId", sessionId) }).buildAsync()
                session.future = future
                future.addListener({
                    if (active !== session) return@addListener
                    try {
                        val controller = future.get()
                        session.controller = controller
                        val listener = object : Player.Listener {
                            override fun onEvents(player: Player, events: Player.Events) {
                                if (active !== session) return
                                if (player.isPlaying) session.started = true
                                if (player.playbackState == Player.STATE_READY && session.ready != null) {
                                    session.prepared = true
                                    val ready = session.ready
                                    session.ready = null
                                    ready?.resolve(snapshot(session).toString())
                                }
                                emitState(session)
                                poll()
                            }
                            override fun onPlayerError(error: PlaybackException) { fail(session, error) }
                        }
                        session.listener = listener
                        controller.addListener(listener)
                        controller.pause()
                        val uri = location(session, data.getString("uri"))
                        val artists = data.getJSONArray("artists")
                        val metadata = MediaMetadata.Builder().setTitle(data.getString("title"))
                            .setArtist((0 until artists.length()).joinToString(" / ") { artists.getString(it) })
                        if (data.has("album")) metadata.setAlbumTitle(data.getString("album"))
                        if (data.has("artwork")) metadata.setArtworkUri(location(session, data.getString("artwork")))
                        val trackKey = JSONArray().put(data.getString("sourceId")).put(data.getString("trackId")).toString()
                        val item = MediaItem.Builder().setMediaId(trackKey).setUri(uri).setMediaMetadata(metadata.build())
                            .setRequestMetadata(MediaItem.RequestMetadata.Builder().setMediaUri(uri).build()).build()
                        controller.setMediaItem(item)
                        controller.prepare()
                    } catch (error: Exception) { fail(session, error) }
                }, ContextCompat.getMainExecutor(context))
            } catch (error: Exception) {
                val session = preparing
                if (session == null) promise.reject("E_PLAYBACK", error.message, error) else fail(session, error)
            }
        }
    }

    private fun command(id: String, promise: Promise, operation: (Session, MediaController) -> Any?) {
        main.post {
            try {
                val session = active?.takeIf { it.id == id } ?: throw CancellationException("播放会话已结束")
                val controller = requireNotNull(session.controller) { "播放会话尚未连接" }
                promise.resolve(operation(session, controller))
                emitState(session)
                poll()
            } catch (error: Exception) { promise.reject("E_PLAYBACK", error.message, error) }
        }
    }

    @ReactMethod fun play(id: String, promise: Promise) = command(id, promise) { session, player -> session.started = true; player.play(); null }
    @ReactMethod fun pause(id: String, promise: Promise) = command(id, promise) { _, player -> player.pause(); null }
    @ReactMethod fun seek(id: String, positionMs: Double, promise: Promise) = command(id, promise) { _, player ->
        require(positionMs.isFinite() && positionMs >= 0) { "播放位置无效" }
        player.seekTo(positionMs.toLong()); null
    }
    @ReactMethod fun snapshot(id: String, promise: Promise) = command(id, promise) { session, _ -> snapshot(session).toString() }
    @ReactMethod fun release(id: String, promise: Promise) {
        main.post {
            try { active?.takeIf { it.id == id }?.let { close(it, true) }; promise.resolve(null) }
            catch (error: Exception) { promise.reject("E_PLAYBACK", error.message, error) }
        }
    }

    override fun onHostResume() { foreground = true; main.post { active?.let(::emitState); poll() } }
    override fun onHostPause() { foreground = false; main.removeCallbacks(progress) }
    override fun onHostDestroy() = Unit
    override fun invalidate() {
        context.removeLifecycleEventListener(this)
        main.post { active?.let { close(it, true) } }
        super.invalidate()
    }
}

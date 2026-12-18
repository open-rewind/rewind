// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
package io.github.openrewind.applemusic

import android.content.Intent
import android.os.Handler
import android.os.Looper
import android.view.KeyEvent
import androidx.core.content.ContextCompat
import androidx.media3.common.MediaItem
import androidx.media3.common.Player
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.google.common.util.concurrent.ListenableFuture

// Apple Music 收到单曲 ID 后会立即播放并扩展队列。仅在用户请求播放时创建连接。
internal class ApplePlayback(
    private val context: ReactApplicationContext,
    val id: String,
    private val trackId: String,
    private var position: Long,
    private var pending: Promise?,
    private val detach: () -> Unit,
) : Player.Listener, MediaController.Listener {
    private val main = Handler(Looper.getMainLooper())
    private var future: ListenableFuture<MediaController>? = null
    private var controller: MediaController? = null
    private var closed = false
    private var foreground = true
    private var duration: Long? = null
    private val timeout = Runnable { fail("Apple Music 未响应，请打开客户端后重试") }
    private var resuming = false
    private val progress = Runnable { update() }

    fun connect(visible: Boolean) {
        foreground = visible
        attempt {
            main.postDelayed(timeout, 15000)
            val request = MediaController.Builder(context, SessionToken(context, appleService))
                .setListener(this).buildAsync()
            future = request
            request.addListener({
                attempt {
                    val player = request.get()
                    check(player.isCommandAvailable(Player.COMMAND_SET_MEDIA_ITEM) &&
                        player.isCommandAvailable(Player.COMMAND_PLAY_PAUSE)) { "Apple Music 未开放播放控制" }
                    controller = player
                    player.pause()
                    player.addListener(this)
                    player.setMediaItem(MediaItem.Builder().setMediaId(trackId).build())
                }
            }, ContextCompat.getMainExecutor(context))
        }
    }

    private fun attempt(block: () -> Unit) {
        if (closed) return
        try {
            block()
        } catch (e: Exception) {
            fail(e.message ?: "无法连接 Apple Music")
        }
    }

    fun visible(value: Boolean) {
        foreground = value
        update()
    }

    override fun onDisconnected(controller: MediaController) {
        if (!closed) fail("Apple Music 播放连接已断开")
    }

    override fun onEvents(player: Player, events: Player.Events) = update()

    override fun onMediaItemTransition(item: MediaItem?, reason: Int) {
        if (closed || pending != null) return
        if (reason == Player.MEDIA_ITEM_TRANSITION_REASON_AUTO ||
            reason == Player.MEDIA_ITEM_TRANSITION_REASON_REPEAT) {
            finish()
        }
    }

    override fun onPositionDiscontinuity(oldPosition: Player.PositionInfo, newPosition: Player.PositionInfo, reason: Int) {
        if (closed || pending != null || oldPosition.mediaItem?.mediaId != trackId) return
        // 客户端也可能通过替换播放列表续播，跨曲淡化时切换点略早于曲终。
        if (newPosition.mediaItem?.mediaId != trackId && isAppleContinuation(reason, oldPosition.positionMs, duration)) {
            finish()
        }
    }

    private fun update(): Unit = attempt {
        val player = controller ?: return@attempt
        main.removeCallbacks(progress)
        if (player.playerError != null) return@attempt fail("Apple Music 无法播放此歌曲")
        val matches = player.currentMediaItem?.mediaId == trackId
        // setMediaItem 会先本地回显目标 ID，随后还可能收到旧曲目的 READY。
        if (pending != null) {
            if (!matches || !player.isPlaying) return@attempt
            main.removeCallbacks(timeout)
            if (position > 0) {
                check(player.isCommandAvailable(Player.COMMAND_SEEK_IN_CURRENT_MEDIA_ITEM)) { "Apple Music 不支持定位" }
                player.seekTo(position)
            }
            pending?.resolve(null)
            pending = null
        }
        if (player.playbackState == Player.STATE_ENDED) return@attempt finish()
        if (!matches) return@attempt fail("Apple Music 已切换到其他歌曲")
        if (resuming && player.isPlaying) {
            main.removeCallbacks(timeout)
            resuming = false
        }
        position = player.currentPosition.coerceAtLeast(0)
        if (player.duration > 0) duration = player.duration
        if (player.playbackState == Player.STATE_IDLE) return@attempt fail("Apple Music 播放已停止")
        if (player.isPlaying || !player.playWhenReady) emit(if (player.isPlaying) "playing" else "paused")
        if (foreground && player.isPlaying) main.postDelayed(progress, 500)
    }

    private fun emit(status: String, error: String? = null) {
        if (!context.hasActiveReactInstance()) return
        val event = Arguments.createMap().apply {
            putString("sessionId", id)
            putString("status", status)
            putDouble("positionMs", position.toDouble())
            duration?.let { putDouble("durationMs", it.toDouble()) }
            error?.let { putString("error", it) }
        }
        context.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            .emit("rewind.appleMusic", event)
    }

    fun command(action: String, positionMs: Long) {
        val player = requireNotNull(controller) { "Apple Music 尚未连接" }
        check(pending == null && player.currentMediaItem?.mediaId == trackId) { "Apple Music 当前歌曲已改变" }
        when (action) {
            "play" -> {
                if (resuming || player.isPlaying) return
                // 控制器的 play() 会在客户端冻结时本地回显播放状态。定向发送播放键，等待服务回报。
                val intent = Intent(Intent.ACTION_MEDIA_BUTTON).setComponent(appleService)
                    .putExtra(Intent.EXTRA_KEY_EVENT, KeyEvent(KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_MEDIA_PLAY))
                check(context.startService(intent) != null) { "无法恢复 Apple Music 播放" }
                resuming = true
                main.postDelayed(timeout, 8000)
            }
            "pause" -> {
                main.removeCallbacks(timeout)
                resuming = false
                player.pause()
            }
            "seek" -> {
                check(player.isCommandAvailable(Player.COMMAND_SEEK_IN_CURRENT_MEDIA_ITEM)) { "Apple Music 不支持定位" }
                player.seekTo(positionMs)
            }
            else -> error("未知的 Apple Music 播放指令")
        }
        update()
    }

    private fun finish() {
        // 先阻止客户端自动续播，回听再处理单曲循环、睡眠定时或跨音源切换。
        try {
            close(pauseNext = true)
        } catch (e: Exception) {
            emit("error", "无法暂停 Apple Music 续播")
            return
        }
        position = duration ?: position
        emit("ended")
    }

    private fun fail(message: String) {
        val starting = pending != null
        close(message)
        if (!starting) emit("error", message)
    }

    fun close(message: String = "Apple Music 播放已取消", pauseNext: Boolean = false) {
        if (closed) return
        closed = true
        detach()
        main.removeCallbacks(timeout)
        main.removeCallbacks(progress)
        pending?.reject("E_APPLE_PLAY", message)
        pending = null
        try {
            controller?.let { player ->
                player.removeListener(this)
                if (player.isConnected && (pauseNext || player.currentMediaItem?.mediaId == trackId)) player.pause()
            }
        } finally {
            future?.let(MediaController::releaseFuture)
        }
    }
}

internal fun isAppleContinuation(reason: Int, position: Long, duration: Long?): Boolean =
    reason == Player.DISCONTINUITY_REASON_AUTO_TRANSITION ||
        (reason == Player.DISCONTINUITY_REASON_REMOVE && duration != null &&
            position > 0 && duration - position in 0..5000L)

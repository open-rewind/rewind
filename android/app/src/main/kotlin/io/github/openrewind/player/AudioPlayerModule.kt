package io.github.openrewind.player

import android.content.ComponentName
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.media.AudioManager
import android.media.audiofx.AudioEffect
import android.net.Uri
import android.os.Handler
import android.os.Bundle
import android.os.Looper
import androidx.core.content.ContextCompat
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.session.MediaController
import androidx.media3.session.SessionCommand
import androidx.media3.session.SessionResult
import androidx.media3.session.SessionToken
import com.facebook.react.bridge.*
import com.google.common.util.concurrent.ListenableFuture
import com.google.common.util.concurrent.Futures
import java.io.File
import java.security.MessageDigest
import io.github.openrewind.plugins.SourceStore
import io.github.openrewind.plugins.NativeEngines
import io.github.openrewind.plugins.EngineAudioProvider

@androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)
class AudioPlayerModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    private val main = Handler(Looper.getMainLooper())
    private val plugins = lazy { SourceStore(context) }
    private var future: ListenableFuture<MediaController>? = null
    private val bundled = ComponentName(context, PlaybackService::class.java)
    private var endpoint: ComponentName? = null
    private val volume = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
    private var prepareListener: Player.Listener? = null
    private var completionListener: Player.Listener? = null
    private var metadata = MediaMetadata.EMPTY
    override fun getName() = "RNAudioPlayer"

    init {
        PlayerBridge.context = context
        PlayerBridge.closeController = ::closeController
    }

    private fun closeController() {
        val pending = future
        future = null
        endpoint = null
        prepareListener = null
        completionListener = null
        EngineAudioProvider.revoke(context)
        if (pending != null) {
            if (pending.isDone && !pending.isCancelled) runCatching { pending.get().stop() }
            MediaController.releaseFuture(pending)
        }
    }
    private fun selectedEngine(): ComponentName {
        val id = requireNotNull(plugins.value.active("engine")) { "请先选择播放引擎" }
        return if (plugins.value.field(id,"origin").startsWith("android-engine:"))
            NativeEngines(context).approved(plugins.value,id) else bundled
    }
    private val remoteListener = object : MediaController.Listener {
        override fun onDisconnected(controller: MediaController) {
            if (endpoint == null || future?.let { it.isDone && !it.isCancelled && runCatching { it.get() }.getOrNull() === controller } != true) return
            closeController()
            PlayerBridge.engineDisconnected()
        }
        override fun onCustomCommand(controller: MediaController, command: SessionCommand, args: Bundle): ListenableFuture<SessionResult> {
            val name = command.customAction.removePrefix("io.github.openrewind.")
            if (name in setOf("nextTrack","previousTrack") && future?.let { it.isDone && !it.isCancelled && it.get() === controller } == true)
                PlayerBridge.action(name)
            return Futures.immediateFuture(SessionResult(SessionResult.RESULT_SUCCESS))
        }
    }
    private fun player(connect: Boolean = false,
        failed: (Exception) -> Unit = { android.util.Log.w("RewindEngine","播放服务不可用",it) },
        block: (MediaController) -> Unit) {
        main.post {
            if (!connect && future == null) return@post
            try {
                val target = if (connect) selectedEngine() else requireNotNull(endpoint)
                if (target != endpoint) closeController()
                endpoint = target
                val pending = future ?: MediaController.Builder(context, SessionToken(context, target))
                    .setListener(remoteListener).setApplicationLooper(Looper.getMainLooper())
                    .setConnectionHints(Bundle().apply { putBoolean("rewindJsController", true) }).buildAsync().also { future = it }
                pending.addListener({
                    if (pending === future && !pending.isCancelled) {
                        try { block(pending.get()) }
                        catch (error: Exception) { closeController(); failed(error) }
                    } else failed(java.util.concurrent.CancellationException("播放引擎连接已切换"))
                }, ContextCompat.getMainExecutor(context))
            } catch (error: Exception) { failed(error) }
        }
    }

    @ReactMethod
    fun prepare(source: String, trackKey: String, callback: Callback) {
        if (plugins.value.active("engine") == null || plugins.value.active("queue") == null) {
            callback.invoke(Arguments.createMap().apply { putInt("type",1);putString("message","请先选择播放引擎和队列") },null)
            return
        }
        player(connect = true, failed = { error ->
            callback.invoke(Arguments.createMap().apply { putInt("type",1); putString("message",error.message) }, null)
        }) { controller ->
            prepareListener?.let { controller.removeListener(it) }
            completionListener?.let { controller.removeListener(it) }
            controller.pause()
            val listener = object : Player.Listener {
                override fun onIsPlayingChanged(isPlaying: Boolean) {
                    if (endpoint != bundled) PlayerBridge.playback(isPlaying)
                }
                override fun onPlaybackStateChanged(state: Int) {
                    if (state == Player.STATE_READY) {
                        controller.removeListener(this)
                        prepareListener = null
                        callback.invoke(null, Arguments.createMap().apply { putDouble("duration", controller.duration.coerceAtLeast(0).toDouble() / 1000) })
                    }
                }
                override fun onPlayerError(error: PlaybackException) {
                    controller.removeListener(this)
                    prepareListener = null
                    callback.invoke(Arguments.createMap().apply { putInt("type", error.errorCode); putString("message", error.message) }, null)
                }
            }
            prepareListener = listener
            controller.addListener(listener)
            val uri = if (source.startsWith("/")) Uri.fromFile(File(source)) else Uri.parse(source)
            val target = requireNotNull(endpoint)
            val digest = MessageDigest.getInstance("SHA-256").digest(trackKey.toByteArray())
            val mediaId = "rewind-track:" + digest.joinToString("") { "%02x".format(it) }
            val item = MediaItem.Builder().setMediaId(mediaId).setMediaMetadata(metadata)
            if (target == bundled) item.setUri(uri)
            else {
                val granted = EngineAudioProvider.allow(context,target.packageName,uri)
                if (controller.sessionExtras.getBoolean("io.github.openrewind.engine.fileReference")) {
                    item.setRequestMetadata(MediaItem.RequestMetadata.Builder().setMediaUri(granted).build())
                } else {
                    item.setUri(granted).setMediaId(granted.toString())
                }
                item.setMediaMetadata(metadata.buildUpon().setArtworkUri(null).build())
            }
            controller.setMediaItem(item.build())
            controller.prepare()
        }
    }

    @ReactMethod
    fun play(callback: Callback) {
        player { controller ->
            completionListener?.let { controller.removeListener(it) }
            val listener = object : Player.Listener {
                override fun onIsPlayingChanged(isPlaying: Boolean) {
                    if (endpoint != bundled) PlayerBridge.playback(isPlaying)
                }
                override fun onPlaybackStateChanged(state: Int) {
                    if (state == Player.STATE_ENDED) {
                        controller.removeListener(this)
                        completionListener = null
                        callback.invoke(true)
                    }
                }
                override fun onPlayerError(error: PlaybackException) {
                    controller.removeListener(this)
                    completionListener = null
                    callback.invoke(false)
                }
            }
            completionListener = listener
            controller.addListener(listener)
            controller.play()
        }
    }

    @ReactMethod fun pause(callback: Callback) { player { it.pause(); callback.invoke() } }
    @ReactMethod fun release() { player(connect = false) { it.pause(); it.clearMediaItems(); EngineAudioProvider.revoke(context) } }
    @ReactMethod fun resetEngine() { main.post { closeController() } }
    @ReactMethod fun getCurrentTime(callback: Callback) { player { callback.invoke(it.currentPosition.toDouble() / 1000, it.isPlaying) } }
    @ReactMethod fun setCurrentTime(seconds: Double, play: Boolean) { player { it.seekTo((seconds * 1000).toLong()); if (play) it.play() } }
    @ReactMethod fun setVolume(left: Double, right: Double) { player { it.volume = left.toFloat() } }

    @ReactMethod
    fun setNowPlaying(info: ReadableMap) {
        main.post {
            val builder = metadata.buildUpon()
            if (info.hasKey("title")) builder.setTitle(info.getString("title"))
            if (info.hasKey("artist")) builder.setArtist(info.getString("artist"))
            if (info.hasKey("album")) builder.setAlbumTitle(info.getString("album"))
            if (info.hasKey("artwork")) builder.setArtworkUri(if (info.isNull("artwork")) null else Uri.parse(info.getString("artwork")))
            metadata = builder.build()
            player { controller ->
                val current = controller.currentMediaItem ?: return@player
                val display = if (endpoint == bundled) metadata else metadata.buildUpon().setArtworkUri(null).build()
                controller.replaceMediaItem(controller.currentMediaItemIndex, current.buildUpon().setMediaMetadata(display).build())
            }
        }
    }

    @ReactMethod fun updatePlayback(info: ReadableMap) { setNowPlaying(info) }
    @ReactMethod fun enableControl(name: String, enabled: Boolean) { main.post { PlayerBridge.controls[name] = enabled } }
    @ReactMethod fun setHandleAudioFocus(enabled: Boolean) {
        main.post { PlayerBridge.handleAudioFocus = enabled; PlayerBridge.audioFocusUpdater?.invoke(enabled) }
    }
    @ReactMethod fun configureCacheSize(megabytes: Double, promise: Promise) {
        main.post {
            if (!megabytes.isFinite() || megabytes < 0) promise.reject("E_CACHE_SIZE", "音频缓存上限无效")
            else { PlayerBridge.maxCacheBytes = (megabytes * 1048576).toLong(); promise.resolve(null) }
        }
    }
    private fun cache(promise: Promise, operation: () -> ((Promise) -> Unit)?) {
        player(connect = true, failed = { promise.reject("E_PLAYER_UNAVAILABLE", it) }) {
            if (endpoint != bundled) promise.reject("E_CACHE_UNSUPPORTED", "当前播放引擎未提供缓存管理")
            else operation()?.invoke(promise) ?: promise.reject("E_PLAYER_UNAVAILABLE", "播放服务不可用")
        }
    }
    @ReactMethod fun getCacheSize(promise: Promise) = cache(promise) { PlayerBridge.cacheSizeReader }
    @ReactMethod fun clearCache(promise: Promise) = cache(promise) { PlayerBridge.cacheClearer }
    @ReactMethod fun getSystemVolume(callback: Callback) { callback.invoke(null, Arguments.createMap().apply { putDouble("volume", volume.getStreamVolume(AudioManager.STREAM_MUSIC).toDouble()) }) }
    @ReactMethod fun setSystemVolume(value: Double) { volume.setStreamVolume(AudioManager.STREAM_MUSIC, value.toInt(), 0) }
    @ReactMethod fun showSystemStreamVolumeUI() { volume.adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_SAME, AudioManager.FLAG_SHOW_UI) }

    @ReactMethod
    fun openEqualizer(promise: Promise) {
        main.post {
            try {
                val activity = context.currentActivity ?: throw IllegalStateException("当前页面不可用")
                val intent = Intent(AudioEffect.ACTION_DISPLAY_AUDIO_EFFECT_CONTROL_PANEL)
                    .putExtra(AudioEffect.EXTRA_PACKAGE_NAME, context.packageName)
                    .putExtra(AudioEffect.EXTRA_CONTENT_TYPE, AudioEffect.CONTENT_TYPE_MUSIC)
                PlayerBridge.audioSessionId?.invoke()?.takeIf { it > 0 }?.let {
                    intent.putExtra(AudioEffect.EXTRA_AUDIO_SESSION, it)
                }
                activity.startActivityForResult(intent, 0)
                promise.resolve(null)
            } catch (error: ActivityNotFoundException) {
                promise.reject("E_EQUALIZER_UNAVAILABLE", "设备未提供均衡器", error)
            } catch (error: Exception) { promise.reject("E_EQUALIZER", error) }
        }
    }

    override fun invalidate() {
        if (plugins.isInitialized()) plugins.value.close()
        PlayerBridge.context = null
        main.post {
            closeController()
            PlayerBridge.closeController = null
        }
        super.invalidate()
    }
}

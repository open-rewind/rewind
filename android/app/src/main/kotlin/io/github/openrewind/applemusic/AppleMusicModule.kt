// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
package io.github.openrewind.applemusic

import android.content.ComponentName
import android.content.Intent
import android.os.Handler
import android.os.Looper
import androidx.core.content.ContextCompat
import androidx.media3.common.MediaMetadata
import androidx.media3.session.MediaBrowser
import androidx.media3.session.MediaController
import androidx.media3.session.MediaLibraryService.LibraryParams
import androidx.media3.session.SessionToken
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.google.common.util.concurrent.ListenableFuture

internal val appleService = ComponentName(
    "com.apple.android.music", "com.apple.android.music.player.MediaPlaybackService"
)
internal val songId = Regex("[1-9][0-9]*")

// 歌手、专辑和单曲都可能同时标为可浏览和可播放，单曲还带有专辑名称。
internal fun isAppleSong(
    id: String, playable: Boolean?, type: Int?, title: CharSequence?, album: CharSequence?
): Boolean =
    playable == true && songId.matches(id) && !title.isNullOrBlank() && !album.isNullOrBlank() &&
        (type == null || type == MediaMetadata.MEDIA_TYPE_MUSIC || type == MediaMetadata.MEDIA_TYPE_MIXED)

internal fun appleArtwork(uri: String?): String? =
    uri?.replace("{w}", "600")?.replace("{h}", "600")

internal class AppleMusicModule(private val context: ReactApplicationContext) :
    ReactContextBaseJavaModule(context), LifecycleEventListener {
    override fun getName() = "RewindAppleMusic"
    private val main = Handler(Looper.getMainLooper())
    private val searches = mutableMapOf<String, Search>()
    private var playback: ApplePlayback? = null
    private var foreground = true

    init { context.addLifecycleEventListener(this) }

    private fun available() = context.packageManager
        .resolveService(Intent().setComponent(appleService), 0)?.serviceInfo?.exported == true

    @ReactMethod fun search(id: String, query: String, promise: Promise) {
        main.post {
            if (!available()) {
                promise.reject("E_APPLE_MISSING", "请先安装或更新 Apple Music")
                return@post
            }
            val search = Search(id, query, promise)
            searches[id] = search
            search.start()
        }
    }

    @ReactMethod fun cancelSearch(id: String) {
        main.post { searches[id]?.fail("搜索已取消") }
    }

    // 每次查询独占连接，避免同词重搜或迟到通知串到下一次请求。
    private inner class Search(val id: String, val query: String, val promise: Promise) : MediaBrowser.Listener {
        private var connection: ListenableFuture<MediaBrowser>? = null
        private var fetching = false
        private val timeout = Runnable { fail("Apple Music 搜索超时，请打开客户端确认已登录") }

        private fun finish(): Boolean {
            if (searches[id] !== this) return false
            searches.remove(id)
            main.removeCallbacks(timeout)
            connection?.let(MediaController::releaseFuture)
            return true
        }

        fun fail(message: String) {
            if (finish()) promise.reject("E_APPLE_SEARCH", message)
        }

        private fun attempt(action: () -> Unit) {
            if (searches[id] !== this) return
            try {
                action()
            } catch (e: Exception) {
                fail("无法搜索 Apple Music，请确认客户端已登录并支持媒体浏览")
            }
        }

        private fun <T> receive(future: ListenableFuture<T>, action: (T) -> Unit) {
            future.addListener({ attempt { action(future.get()) } }, ContextCompat.getMainExecutor(context))
        }

        fun start() = attempt {
            main.postDelayed(timeout, 12000)
            val future = MediaBrowser.Builder(context, SessionToken(context, appleService))
                .setListener(this).buildAsync()
            connection = future
            receive(future) { browser ->
                receive(browser.search(query, null)) { result ->
                    if (result.resultCode != 0) fail("Apple Music 拒绝搜索（${result.resultCode}）")
                }
            }
        }

        override fun onDisconnected(controller: MediaController) = fail("Apple Music 搜索连接已断开")

        override fun onSearchResultChanged(browser: MediaBrowser, query: String, itemCount: Int, params: LibraryParams?) {
            if (query != this.query || fetching) return
            fetching = true
            attempt {
                val tracks = Arguments.createArray()
                if (itemCount == 0) {
                    if (finish()) promise.resolve(tracks)
                    return@attempt
                }
                receive(browser.getSearchResult(query, 0, 20, params)) { result ->
                    val items = result.value
                    if (result.resultCode != 0 || items == null) {
                        fail("读取 Apple Music 搜索结果失败（${result.resultCode}）")
                        return@receive
                    }
                    for (item in items) {
                        val metadata = item.mediaMetadata
                        if (!isAppleSong(item.mediaId, metadata.isPlayable, metadata.mediaType,
                                metadata.title, metadata.albumTitle)) continue
                        tracks.pushMap(Arguments.createMap().apply {
                            putString("id", item.mediaId)
                            putString("title", metadata.title.toString())
                            putString("artist", metadata.artist?.toString())
                            putString("album", metadata.albumTitle?.toString())
                            putString("artwork", appleArtwork(metadata.artworkUri?.toString()))
                            metadata.durationMs?.takeIf { it > 0 }?.let { putDouble("durationMs", it.toDouble()) }
                        })
                    }
                    if (finish()) promise.resolve(tracks)
                }
            }
        }
    }

    @ReactMethod fun start(id: String, trackId: String, positionMs: Double, promise: Promise) {
        main.post {
            try {
                check(available()) { "请先安装或更新 Apple Music" }
                require(songId.matches(trackId) && positionMs.isFinite() && positionMs >= 0) { "Apple Music 点播参数无效" }
                check(playback == null) { "上一首 Apple Music 歌曲尚未释放" }
                val session = ApplePlayback(context, id, trackId, positionMs.toLong(), promise) { playback = null }
                playback = session
                session.connect(foreground)
            } catch (e: Exception) {
                promise.reject("E_APPLE_PLAY", e.message, e)
            }
        }
    }

    @ReactMethod fun command(id: String, action: String, positionMs: Double, promise: Promise) {
        main.post {
            try {
                val session = playback?.takeIf { it.id == id }
                if (action == "release") session?.close()
                else requireNotNull(session) { "Apple Music 播放会话已结束" }.command(action, positionMs.toLong())
                promise.resolve(null)
            } catch (e: Exception) {
                promise.reject("E_APPLE_PLAY", e.message, e)
            }
        }
    }

    override fun onHostResume() { foreground = true; playback?.visible(true) }
    override fun onHostPause() { foreground = false; playback?.visible(false) }
    override fun onHostDestroy() = Unit

    override fun invalidate() {
        context.removeLifecycleEventListener(this)
        main.post {
            searches.values.toList().forEach { it.fail("搜索已取消") }
            playback?.close()
        }
        super.invalidate()
    }
}

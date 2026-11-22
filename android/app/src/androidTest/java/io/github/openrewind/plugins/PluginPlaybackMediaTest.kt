// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
package io.github.openrewind.plugins

import android.net.Uri
import android.os.Handler
import android.os.Looper
import androidx.media3.common.MediaItem
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.session.MediaController
import androidx.media3.session.MediaSession
import androidx.test.platform.app.InstrumentationRegistry
import com.google.common.util.concurrent.Futures
import com.google.common.util.concurrent.ListenableFuture
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Test
import java.util.UUID
import java.util.concurrent.ArrayBlockingQueue
import java.util.concurrent.FutureTask
import java.util.concurrent.TimeUnit

@androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)
class PluginPlaybackMediaTest {
    private val main = Handler(Looper.getMainLooper())
    private fun <T> onMain(action: () -> T): T {
        val task = FutureTask<T> { action() }
        main.post(task)
        return task.get(5, TimeUnit.SECONDS)
    }
    private fun media() = JSONObject().put("sourceId", "test.sdk-source").put("trackId", "catalog-track")
        .put("title", "SDK 曲目").put("artists", JSONArray().put("演奏者"))

    @Test(timeout = 20000)
    fun opaqueResourceReachesRealMediaSessionWithoutInventingUri() {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        val resource = JSONObject().put("kind", "test.sdk-track").put("payload", JSONObject()
            .put("catalogId", "catalog-track").put("options", JSONArray().put("lossless").put(JSONObject.NULL)))
        val item = playbackMediaItem(media().put("resource", resource)) {
            throw AssertionError("无 URI 的资源不应申请文件读权")
        }
        val received = ArrayBlockingQueue<MediaItem>(1)
        var player: ExoPlayer? = null
        var session: MediaSession? = null
        var controllerFuture: ListenableFuture<MediaController>? = null
        try {
            val future = onMain {
                val backendPlayer = ExoPlayer.Builder(context).build().also { player = it }
                val backendSession = MediaSession.Builder(context, backendPlayer)
                    .setId("test.resource.${UUID.randomUUID()}")
                    .setCallback(object : MediaSession.Callback {
                        override fun onAddMediaItems(session: MediaSession, controller: MediaSession.ControllerInfo,
                            mediaItems: List<MediaItem>): ListenableFuture<List<MediaItem>> {
                            received.add(mediaItems.single())
                            // 此会话验证 Media3 传输，不解析 SDK 资源或开始播放。
                            return Futures.immediateFuture(emptyList())
                        }
                    }).build().also { session = it }
                MediaController.Builder(context, backendSession.token)
                    .setApplicationLooper(Looper.getMainLooper()).buildAsync().also { controllerFuture = it }
            }
            val controller = future.get(5, TimeUnit.SECONDS)
            onMain { controller.setMediaItem(item) }
            val delivered = requireNotNull(received.poll(5, TimeUnit.SECONDS)) { "目标会话未收到资源" }
            assertNull(delivered.localConfiguration)
            assertNull(delivered.requestMetadata.mediaUri)
            assertEquals(resource.toString(), delivered.requestMetadata.extras?.getString(PLAYBACK_RESOURCE_EXTRA))
            assertEquals(item.mediaId, delivered.mediaId)
            assertEquals("SDK 曲目", delivered.mediaMetadata.title.toString())
        } finally {
            onMain {
                controllerFuture?.let(MediaController::releaseFuture)
                session?.release()
                player?.release()
            }
        }
    }

    @Test
    fun uriResourcesUseSessionLocationsAndRequireResourceIdentity() {
        val source = "content://test.source/audio/7"
        val artwork = "content://test.source/artwork/7"
        val locations = mutableListOf<String>()
        val item = playbackMediaItem(media().put("uri", source).put("artwork", artwork)) {
            locations.add(it)
            Uri.parse("content://test.session/${locations.size}")
        }
        assertEquals(listOf(source, artwork), locations)
        assertEquals(Uri.parse("content://test.session/1"), item.requestMetadata.mediaUri)
        assertEquals(item.requestMetadata.mediaUri, item.localConfiguration?.uri)
        assertEquals(Uri.parse("content://test.session/2"), item.mediaMetadata.artworkUri)
        assertNull(item.requestMetadata.extras)
        assertThrows(IllegalArgumentException::class.java) { playbackMediaItem(media(), Uri::parse) }
        assertThrows(IllegalArgumentException::class.java) {
            playbackMediaItem(media().put("resource", JSONObject().put("kind", "test.sdk-track")), Uri::parse)
        }
    }
}

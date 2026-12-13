// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
package io.github.openrewind

import android.graphics.BitmapFactory
import android.net.Uri
import androidx.core.content.FileProvider
import android.os.Handler
import android.os.Looper
import android.webkit.CookieManager
import androidx.media3.common.C
import androidx.media3.database.StandaloneDatabaseProvider
import androidx.media3.datasource.DataSpec
import androidx.media3.datasource.FileDataSource
import androidx.media3.datasource.cache.CacheDataSource
import androidx.media3.datasource.cache.SimpleCache
import androidx.test.platform.app.InstrumentationRegistry
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.BridgeReactContext
import io.github.openrewind.mediaengine.AdjustableCacheEvictor
import io.github.openrewind.mediaengine.MediaEngineCache
import java.io.ByteArrayOutputStream
import java.io.File
import java.lang.reflect.Proxy
import java.util.UUID
import java.util.concurrent.ArrayBlockingQueue
import java.util.concurrent.CountDownLatch
import java.util.concurrent.FutureTask
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import org.junit.Assert.*
import org.junit.Test

@androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)
class NativeCapabilitiesTest {
    private val main = Handler(Looper.getMainLooper())
    private val context = InstrumentationRegistry.getInstrumentation().targetContext

    private fun <T> onMain(action: () -> T): T {
        val task = FutureTask<T> { action() }
        main.post(task)
        return task.get(5, TimeUnit.SECONDS)
    }

    private class Result {
        val values = ArrayBlockingQueue<Pair<String, Any?>>(8)
        val promise = Proxy.newProxyInstance(Promise::class.java.classLoader, arrayOf(Promise::class.java)) { proxy, method, args ->
            when (method.name) {
                "hashCode" -> System.identityHashCode(proxy)
                "equals" -> proxy === args?.firstOrNull()
                "toString" -> "TestPromise"
                else -> { values.add(method.name to args?.firstOrNull()); null }
            }
        } as Promise
        fun next() = requireNotNull(values.poll(5, TimeUnit.SECONDS)) { "原生操作未结束" }
    }

    @Test(timeout = 15000)
    fun lyricCardsScaleWithTextAndStayInTheSharedCache() {
        @Suppress("DEPRECATION")
        val module = RewindArtworkModule(BridgeReactContext(context))
        fun height(text: String): Int {
            val result = Result()
            module.createLyricCard("标题", "歌手", text, null, "#582336", "#192233", result.promise)
            val (action, name) = result.next()
            assertEquals("resolve", action)
            val file = File(context.cacheDir, "lyric-cards/$name")
            try {
                val uri = FileProvider.getUriForFile(context, "${context.packageName}.lyrics", file)
                assertEquals("image/png", context.contentResolver.getType(uri))
                val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
                context.contentResolver.openInputStream(uri).use { BitmapFactory.decodeStream(it, null, bounds) }
                assertEquals(1080, bounds.outWidth)
                return bounds.outHeight
            } finally {
                file.delete()
            }
        }
        try {
            val single = height("第一行")
            assertTrue(single > 0)
            assertTrue(height("第一行\n第二行\n第三行") > single)
            val over = Result()
            module.createLyricCard("标题", "", "字".repeat(151), null, "#582336", "#192233", over.promise)
            assertEquals("reject" to "E_LYRIC_CARD", over.next())
        } finally {
            module.invalidate()
        }
    }

    @Test(timeout = 15000)
    fun clearingOnePlatformRemovesDomainCookiesAndKeepsOtherAccounts() {
        val suffix = UUID.randomUUID().toString().replace("-", "")
        val origin = "https://music.$suffix.example/"
        val other = "https://other.$suffix.test/"
        fun set(url: String, header: String) {
            val finished = ArrayBlockingQueue<Boolean>(1)
            onMain { CookieManager.getInstance().setCookie(url, header) { finished.add(it) } }
            assertEquals(true, finished.poll(5, TimeUnit.SECONDS))
        }
        set(origin, "host_session=host; Path=/; Secure; HttpOnly")
        set(origin, "domain_session=domain; Domain=.$suffix.example; Path=/; Secure; HttpOnly")
        set(other, "other_session=keep; Path=/; Secure")
        @Suppress("DEPRECATION")
        val module = RewindCookiesModule(BridgeReactContext(context))
        try {
            val result = Result()
            module.clear(origin, result.promise)
            assertEquals("resolve" to true, result.next())
            assertTrue(onMain { CookieManager.getInstance().getCookie(origin).isNullOrBlank() })
            assertEquals("other_session=keep", onMain { CookieManager.getInstance().getCookie(other) })
        } finally {
            val clearOther = Result()
            module.clear(other, clearOther.promise)
            clearOther.next()
            module.invalidate()
        }
    }

    @Test(timeout = 15000)
    fun cachedBytesSurviveUpstreamRemovalAndChangingLimitEvictsThenClearsThem() {
        val directory = File(context.cacheDir, "cache-test-${UUID.randomUUID()}").apply { mkdirs() }
        val provider = StandaloneDatabaseProvider(context)
        val evictor = AdjustableCacheEvictor(8)
        val cache = SimpleCache(File(directory, "cache"), evictor, provider)
        fun read(file: File): ByteArray {
            val source = CacheDataSource.Factory().setCache(cache).setUpstreamDataSourceFactory(FileDataSource.Factory()).createDataSource()
            val output = ByteArrayOutputStream()
            try {
                source.open(DataSpec(Uri.fromFile(file)))
                val buffer = ByteArray(8)
                while (true) {
                    val count = source.read(buffer, 0, buffer.size)
                    if (count == C.RESULT_END_OF_INPUT) break
                    output.write(buffer, 0, count)
                }
                return output.toByteArray()
            } finally { source.close() }
        }
        try {
            val first = File(directory, "first").apply { writeBytes(byteArrayOf(1, 2, 3, 4)) }
            val second = File(directory, "second").apply { writeBytes(byteArrayOf(5, 6, 7, 8)) }
            assertArrayEquals(byteArrayOf(1, 2, 3, 4), read(first))
            assertTrue(first.delete())
            assertArrayEquals(byteArrayOf(1, 2, 3, 4), read(first))
            read(second)
            assertEquals(8L, cache.cacheSpace)
            evictor.resize(cache, 4)
            assertEquals(4L, cache.cacheSpace)
            for (key in cache.keys) cache.removeResource(key)
            assertEquals(0L, cache.cacheSpace)
        } finally {
            cache.release()
            provider.close()
            directory.deleteRecursively()
        }
    }

    @Test(timeout = 15000)
    fun cacheLimitPersistsAcrossBridgeInstances() {
        val previous = MediaEngineCache.limit(context)
        @Suppress("DEPRECATION")
        val writer = RewindAudioControlsModule(BridgeReactContext(context))
        @Suppress("DEPRECATION")
        val reader = RewindAudioControlsModule(BridgeReactContext(context))
        try {
            val saved = Result()
            writer.configureCacheSize(previous + 1, saved.promise)
            assertEquals("resolve" to null, saved.next())
            writer.invalidate()
            val read = Result()
            reader.getCacheLimit(read.promise)
            assertEquals("resolve" to previous + 1, read.next())
        } finally {
            writer.invalidate()
            reader.invalidate()
            MediaEngineCache.configure(context, previous)
        }
    }

    @Test(timeout = 15000)
    fun invalidationRejectsRunningAndQueuedWorkWithoutLateCallbacks() {
        val queue = RewindTaskQueue()
        val started = CountDownLatch(1)
        val finished = CountDownLatch(1)
        val running = Result()
        val waiting = Result()
        val queuedRan = AtomicBoolean()
        queue.execute(running.promise, "E_TEST", "测试失败") {
            started.countDown()
            try { CountDownLatch(1).await(); null } finally { finished.countDown() }
        }
        assertTrue(started.await(5, TimeUnit.SECONDS))
        queue.execute(waiting.promise, "E_TEST", "测试失败") { queuedRan.set(true); null }
        queue.close()
        assertEquals("reject" to "E_MODULE_CLOSED", running.next())
        assertEquals("reject" to "E_MODULE_CLOSED", waiting.next())
        assertTrue(finished.await(5, TimeUnit.SECONDS))
        assertFalse(queuedRan.get())
        assertTrue(running.values.isEmpty())
        assertTrue(waiting.values.isEmpty())
    }
}

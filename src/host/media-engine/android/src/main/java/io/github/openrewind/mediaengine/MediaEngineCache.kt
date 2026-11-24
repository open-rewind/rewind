// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
package io.github.openrewind.mediaengine

import android.content.Context
import androidx.media3.database.StandaloneDatabaseProvider
import androidx.media3.datasource.cache.Cache
import androidx.media3.datasource.cache.CacheEvictor
import androidx.media3.datasource.cache.CacheSpan
import androidx.media3.datasource.cache.LeastRecentlyUsedCacheEvictor
import androidx.media3.datasource.cache.SimpleCache
import java.io.File

@androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)
internal class AdjustableCacheEvictor(maxBytes: Long) : CacheEvictor {
    private var delegate = LeastRecentlyUsedCacheEvictor(maxBytes)

    fun resize(cache: Cache, maxBytes: Long) = synchronized(cache) {
        val spans = cache.keys.flatMap { cache.getCachedSpans(it) }.sortedBy { it.lastTouchTimestamp }
        delegate = LeastRecentlyUsedCacheEvictor(maxBytes)
        delegate.onCacheInitialized()
        spans.forEach { delegate.onSpanAdded(cache, it) }
    }

    override fun requiresCacheSpanTouches() = true
    override fun onCacheInitialized() = delegate.onCacheInitialized()
    override fun onStartFile(cache: Cache, key: String, position: Long, length: Long) = delegate.onStartFile(cache, key, position, length)
    override fun onSpanAdded(cache: Cache, span: CacheSpan) = delegate.onSpanAdded(cache, span)
    override fun onSpanRemoved(cache: Cache, span: CacheSpan) = delegate.onSpanRemoved(cache, span)
    override fun onSpanTouched(cache: Cache, oldSpan: CacheSpan, newSpan: CacheSpan) = delegate.onSpanTouched(cache, oldSpan, newSpan)
}

@androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)
object MediaEngineCache {
    private const val DEFAULT_LIMIT_BYTES = 200L * 1048576
    private var cache: SimpleCache? = null
    private var database: StandaloneDatabaseProvider? = null
    private var evictor: AdjustableCacheEvictor? = null
    private var users = 0

    @Synchronized
    fun acquire(context: Context): SimpleCache {
        if (cache == null) {
            val application = context.applicationContext
            val limit = MediaEngineSettings.preferences(application).getLong("cacheBytes", DEFAULT_LIMIT_BYTES)
            val eviction = AdjustableCacheEvictor(limit)
            val provider = StandaloneDatabaseProvider(application)
            cache = SimpleCache(File(application.cacheDir, "media-engine"), eviction, provider)
            database = provider
            evictor = eviction
        }
        users++
        return requireNotNull(cache)
    }

    @Synchronized
    fun release() {
        check(users > 0) { "缓存引用已释放" }
        if (--users == 0) {
            cache?.release()
            database?.close()
            cache = null
            database = null
            evictor = null
        }
    }

    private fun <T> use(context: Context, operation: (SimpleCache) -> T): T {
        val current = acquire(context)
        try { return operation(current) } finally { release() }
    }

    @Synchronized
    fun configure(context: Context, megabytes: Double) {
        require(megabytes.isFinite() && megabytes >= 0 && megabytes <= Long.MAX_VALUE.toDouble() / 1048576) { "音频缓存上限无效" }
        val bytes = (megabytes * 1048576).toLong()
        check(MediaEngineSettings.preferences(context).edit().putLong("cacheBytes", bytes).commit()) { "缓存设置保存失败" }
        use(context) { current -> requireNotNull(evictor).resize(current, bytes) }
    }

    fun size(context: Context): Long = use(context) { it.cacheSpace }

    fun limit(context: Context): Double =
        MediaEngineSettings.preferences(context).getLong("cacheBytes", DEFAULT_LIMIT_BYTES) / 1048576.0

    fun clear(context: Context) = use(context) { current ->
        for (key in current.keys) current.removeResource(key)
    }
}

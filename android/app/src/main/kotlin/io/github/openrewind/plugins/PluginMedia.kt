// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
package io.github.openrewind.plugins

import android.net.Uri
import android.content.ContentUris
import android.content.Context
import android.provider.MediaStore
import androidx.media3.datasource.ContentDataSource
import androidx.media3.datasource.DataSource
import androidx.media3.datasource.DataSpec
import androidx.media3.datasource.TransferListener
import androidx.media3.datasource.okhttp.OkHttpDataSource
import okhttp3.HttpUrl.Companion.toHttpUrl

@androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)
internal class PluginMedia(private val store: SourceStore, private val fallback: DataSource, private val context: Context) : DataSource {
    private val listeners = mutableListOf<TransferListener>()
    private var active: DataSource? = null

    override fun open(dataSpec: DataSpec): Long {
        val uri = dataSpec.uri
        if (uri.scheme != SCHEME) {
            active = fallback
            return fallback.open(dataSpec)
        }
        val id = requireNotNull(uri.host)
        if (uri.path == "/local") {
            store.authorizeLibrary(id)
            val target = ContentUris.withAppendedId(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, requireNotNull(uri.getQueryParameter("id")).toLong())
            val source = ContentDataSource(context)
            listeners.forEach(source::addTransferListener)
            active = source
            return source.open(dataSpec.withUri(target))
        }
        val target = requireNotNull(uri.getQueryParameter("url")).toHttpUrl()
        val client = SourceNetwork.client(store.hosts(id, "mediaHosts"))
        val source = OkHttpDataSource.Factory(client).createDataSource()
        listeners.forEach(source::addTransferListener)
        active = source
        return source.open(dataSpec.withUri(Uri.parse(target.toString())))
    }
    override fun addTransferListener(listener: TransferListener) {
        listeners.add(listener)
        fallback.addTransferListener(listener)
    }
    override fun getUri(): Uri? = active?.uri
    override fun read(buffer: ByteArray, offset: Int, length: Int) = requireNotNull(active).read(buffer, offset, length)
    override fun close() { try { active?.close() } finally { active = null } }

    companion object {
        private const val SCHEME = "rewind-media"
        fun location(store: SourceStore, id: String, raw: String): String {
            if (raw.startsWith("local-audio:")) {
                store.authorizeLibrary(id)
                val key = raw.removePrefix("local-audio:").toLong()
                require(key > 0) { "本地媒体标识无效" }
                return Uri.Builder().scheme(SCHEME).authority(id).path("/local").appendQueryParameter("id",key.toString()).build().toString()
            }
            val url = raw.toHttpUrl()
            SourceNetwork.authorize(store.hosts(id, "mediaHosts"), url)
            return Uri.Builder().scheme(SCHEME).authority(id).path("/audio").appendQueryParameter("url", url.toString()).build().toString()
        }
    }
}

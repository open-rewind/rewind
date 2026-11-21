// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
package io.github.openrewind.plugins

import android.net.Uri
import androidx.media3.datasource.DataSource
import androidx.media3.datasource.DataSpec
import androidx.media3.datasource.TransferListener
import androidx.media3.datasource.okhttp.OkHttpDataSource
import okhttp3.HttpUrl.Companion.toHttpUrl

@androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)
internal class PluginMedia(private val store: SourceStore, private val fallback: DataSource) : DataSource {
    private val listeners = mutableListOf<TransferListener>()
    private var active: DataSource? = null

    override fun open(dataSpec: DataSpec): Long {
        val uri = dataSpec.uri
        if (uri.scheme != SCHEME) {
            active = fallback
            return fallback.open(dataSpec)
        }
        val id = requireNotNull(uri.host)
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
            val url = raw.toHttpUrl()
            SourceNetwork.authorize(store.hosts(id, "mediaHosts"), url)
            return Uri.Builder().scheme(SCHEME).authority(id).path("/audio").appendQueryParameter("url", url.toString()).build().toString()
        }
    }
}

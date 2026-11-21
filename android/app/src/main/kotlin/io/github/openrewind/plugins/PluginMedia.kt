// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
package io.github.openrewind.plugins

import android.net.Uri
import androidx.media3.datasource.DataSource
import androidx.media3.datasource.DataSpec
import androidx.media3.datasource.TransferListener
import androidx.media3.datasource.okhttp.OkHttpDataSource
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.OkHttpClient
import org.json.JSONObject
import java.io.IOException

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
        val permissions = hosts(store, id)
        val client = transport.newBuilder().addInterceptor { chain ->
            var request = chain.request()
            for (hop in 0..8) {
                authorize(permissions, request.url)
                val response = chain.proceed(request)
                if (response.code !in setOf(301,302,303,307,308)) return@addInterceptor response
                response.use {
                    val next = it.header("Location")?.let(request.url::resolve) ?: throw IOException("媒体重定向地址无效")
                    request = request.newBuilder().url(next).build()
                }
            }
            throw IOException("媒体重定向过多")
        }.build()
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
        private val transport = OkHttpClient.Builder().followRedirects(false).followSslRedirects(false).build()
        private fun hosts(store: SourceStore, id: String): Set<String> {
            val values = JSONObject(store.field(id,"manifest")).getJSONObject("permissions").getJSONArray("mediaHosts")
            return (0 until values.length()).mapTo(mutableSetOf()) { values.getString(it) }
        }
        private fun authorize(hosts: Set<String>, url: HttpUrl) {
            if (!url.isHttps || url.port != 443 || url.username.isNotEmpty() || url.password.isNotEmpty() || url.host !in hosts)
                throw IOException("音源未获准读取此媒体地址")
        }
        fun location(store: SourceStore, id: String, raw: String): String {
            val url = raw.toHttpUrl()
            authorize(hosts(store, id), url)
            return Uri.Builder().scheme(SCHEME).authority(id).path("/audio").appendQueryParameter("url", url.toString()).build().toString()
        }
    }
}

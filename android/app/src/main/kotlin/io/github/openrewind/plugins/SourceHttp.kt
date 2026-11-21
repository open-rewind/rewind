// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
package io.github.openrewind.plugins

import okhttp3.Call
import okhttp3.Cookie
import okhttp3.CookieJar
import okhttp3.HttpUrl
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONObject
import org.json.JSONArray
import java.io.IOException
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

internal object SourceNetwork {
    private val transport = OkHttpClient.Builder().followRedirects(false).followSslRedirects(false).build()

    fun authorize(hosts: Set<String>, url: HttpUrl) {
        val allowed = url.host in hosts || hosts.any { it.startsWith("*.") && url.host.endsWith(it.substring(1)) }
        if (!url.isHttps || url.port != 443 || url.username.isNotEmpty() || url.password.isNotEmpty() || !allowed)
            throw IOException("音源未获准访问此地址")
    }

    fun client(hosts: Set<String>) = transport.newBuilder().addInterceptor { chain ->
        var request = chain.request()
        for (hop in 0..8) {
            authorize(hosts, request.url)
            val response = chain.proceed(request)
            if (response.code !in setOf(301, 302, 303, 307, 308)) return@addInterceptor response
            response.use {
                val next = it.header("Location")?.let(request.url::resolve) ?: throw IOException("重定向地址无效")
                request = request.newBuilder().url(next).build()
            }
        }
        throw IOException("重定向过多")
    }.build()
}

/** 每个插件和请求主机各自保存 Cookie，重定向按目标主机重新选择。 */
internal class SourceCookies(private val data: PluginData) : CookieJar {
    private fun stored(url: HttpUrl): List<Cookie> {
        val json = data.cookies(url.host) ?: return emptyList()
        val values = JSONArray(json)
        return (0 until values.length()).mapNotNull { Cookie.parse(url,values.getString(it)) }
            .filter { it.expiresAt > System.currentTimeMillis() }
    }
    override fun loadForRequest(url: HttpUrl) = stored(url).filter { it.matches(url) }
    override fun saveFromResponse(url: HttpUrl, cookies: List<Cookie>) {
        val entries = (stored(url) + cookies).associateBy { Triple(it.name,it.domain,it.path) }.values
            .filter { it.expiresAt > System.currentTimeMillis() }
        data.cookies(url.host, JSONArray(entries.map(Cookie::toString)).toString())
    }
}

internal class SourceHttp(private val data: PluginData? = null, private val library: LocalAudio? = null) {
    val cancelled = AtomicBoolean()
    @Volatile private var active: Call? = null
    private var client: OkHttpClient? = null

    fun allow(hosts: Set<String>) { client = SourceNetwork.client(hosts) }
    fun storage(input: ByteArray): ByteArray {
        val response = try {
            check(!cancelled.get()) { "请求已取消" }
            val args = org.json.JSONArray(input.decodeToString())
            val value = if (args.getString(0) == "localAudio") requireNotNull(library).search(args)
                else requireNotNull(data) { "未授权插件存储" }.access(args)
            JSONObject().put("value",value)
        } catch (error: Exception) { JSONObject().put("error",error.message ?: error.javaClass.simpleName) }
        return response.toString().toByteArray()
    }
    fun cancel() {
        cancelled.set(true)
        active?.cancel()
    }

    // JNI 传递 UTF-8 数据。错误同样编码为 JSON，交由插件的 Promise 报告。
    fun get(input: ByteArray): ByteArray {
        val result = try {
            val options = JSONArray(input.decodeToString())
            val base = requireNotNull(client) { "未授权网络请求" }
            val transport = if (options.getBoolean(1)) base.newBuilder()
                .cookieJar(SourceCookies(requireNotNull(data) { "未授权账号会话" })).build() else base
            val call = transport.newCall(Request.Builder().url(options.getString(0)).build())
            active = call
            call.timeout().timeout(8, TimeUnit.SECONDS)
            check(!cancelled.get()) { "请求已取消" }
            call.execute().use { response ->
                val body = requireNotNull(response.body)
                val source = body.source()
                require(!source.request(1024L * 1024 + 1)) { "音源响应超过 1 MiB" }
                JSONObject().put("status", response.code).put("text", source.readUtf8())
            }
        } catch (error: Exception) {
            JSONObject().put("error", error.message ?: error.javaClass.simpleName)
        } finally { active = null }
        return result.toString().toByteArray()
    }
}

// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
package io.github.openrewind.plugins

import android.net.Uri
import android.app.Activity
import android.content.Intent
import android.os.SystemClock
import android.provider.OpenableColumns
import android.util.Log
import com.facebook.react.bridge.*
import org.json.JSONArray
import org.json.JSONObject
import org.json.JSONTokener
import java.io.ByteArrayOutputStream
import java.util.UUID
import java.util.concurrent.ArrayBlockingQueue
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.ThreadPoolExecutor
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

internal class SourceModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    override fun getName() = "RewindSources"
    private val store = SourceStore(context)
    private val worker = ThreadPoolExecutor(1, 1, 0, TimeUnit.SECONDS, ArrayBlockingQueue<Runnable>(16))
    private var pending: Pair<String, SourceCandidate>? = null
    private val calls = ConcurrentHashMap<String, SourceHttp>()
    private var picker: Promise? = null
    private val listener = object : BaseActivityEventListener() {
        override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?) {
            if (requestCode != 4207) return
            picker?.resolve(if (resultCode == Activity.RESULT_OK) data?.data?.toString() else null)
            picker = null
        }
    }
    init { context.addActivityEventListener(listener) }

    @ReactMethod fun pick(promise: Promise) {
        UiThreadUtil.runOnUiThread {
            try {
                check(picker == null) { "正在选择文件" }
                val activity = requireNotNull(context.currentActivity) { "当前页面不可用" }
                val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*").addCategory(Intent.CATEGORY_OPENABLE)
                activity.startActivityForResult(intent, 4207)
                picker = promise
            } catch (error: Exception) { promise.reject("E_SOURCE_PICK", error.message, error) }
        }
    }

    private fun run(promise: Promise, block: () -> Any?) {
        try {
            worker.execute {
                try { promise.resolve(block()) }
                catch (error: Exception) { promise.reject("E_SOURCE", error.message, error) }
            }
        } catch (error: java.util.concurrent.RejectedExecutionException) { promise.reject("E_SOURCE_BUSY", "音源任务繁忙", error) }
    }

    @ReactMethod fun list(promise: Promise) = run(promise) { store.list().toString() }

    @ReactMethod fun inspect(location: String, promise: Promise) = run(promise) {
        pending = null
        val uri = Uri.parse(location)
        require(uri.scheme == "content") { "请选择系统文件" }
        val name = context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME),null,null,null)?.use {
            if (it.moveToFirst()) it.getString(0) else null
        } ?: error("无法读取文件名")
        val text = requireNotNull(context.contentResolver.openInputStream(uri)).use { input ->
            val out = ByteArrayOutputStream()
            val buffer = ByteArray(8192)
            while (true) {
                val length = input.read(buffer)
                if (length < 0) break
                require(out.size() + length <= 4 * 1024 * 1024) { "音源文件超过 4 MiB" }
                out.write(buffer, 0, length)
            }
            out.toString("UTF-8")
        }
        val candidate = when {
            name.endsWith(".ts") -> SourceRuntime.compile(context, text).let { SourceCandidate(it.getJSONObject("manifest"), it.getString("code"), "") }
            name.endsWith(".orp") -> SourceCandidate.signed(text)
            else -> error("请选择 .ts 或 .orp 文件")
        }
        store.checkIdentity(candidate)
        val token = UUID.randomUUID().toString()
        pending = token to candidate
        candidate.summary().put("token", token).toString()
    }

    @ReactMethod fun install(token: String, promise: Promise) = run(promise) {
        val (expected, candidate) = pending ?: error("请重新选择音源")
        require(token == expected) { "待安装音源已改变" }
        pending = null
        SourceRuntime.call(candidate.code, null, JSONArray(), AtomicBoolean())
        store.install(candidate)
        null
    }

    @ReactMethod fun invoke(id: String, method: String, args: String, request: String, promise: Promise) {
        val http = SourceHttp()
        val cancelled = http.cancelled
        calls[request] = http
        try {
            worker.execute {
                try {
                    check(!cancelled.get()) { "音源请求已取消" }
                    val start = SystemClock.elapsedRealtime()
                    val hosts = store.hosts(id, "requestHosts")
                    val capability = http.takeIf { hosts.isNotEmpty() }?.apply { allow(hosts) }
                    val result = SourceRuntime.call(store.field(id, "code"), method, JSONArray(args), cancelled, capability)
                    Log.i("RewindSource", "cachedCallMs=${SystemClock.elapsedRealtime()-start} method=$method")
                    check(!cancelled.get()) { "音源请求已取消" }
                    val output = if (method == "resolve") {
                        val url = JSONTokener(result).nextValue() as String
                        PluginMedia.location(store, id, url)
                    } else result
                    promise.resolve(output)
                } catch (error: Exception) { promise.reject("E_SOURCE", error.message, error) }
                finally { calls.remove(request) }
            }
        } catch (error: java.util.concurrent.RejectedExecutionException) {
            calls.remove(request)
            promise.reject("E_SOURCE_BUSY", "音源任务繁忙", error)
        }
    }

    @ReactMethod fun cancel(request: String) { calls[request]?.cancel() }
    override fun invalidate() {
        context.removeActivityEventListener(listener)
        calls.values.forEach { it.cancel() }
        worker.shutdown()
        super.invalidate()
    }
}

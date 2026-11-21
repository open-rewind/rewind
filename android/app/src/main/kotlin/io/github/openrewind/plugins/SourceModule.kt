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
import okhttp3.Request
import okhttp3.HttpUrl.Companion.toHttpUrl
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
    private val downloads = ThreadPoolExecutor(1, 1, 0, TimeUnit.SECONDS, ArrayBlockingQueue<Runnable>(16))
    private val github = SourceNetwork.client(setOf("api.github.com","github.com","raw.githubusercontent.com",
        "release-assets.githubusercontent.com","objects.githubusercontent.com")).newBuilder().callTimeout(15, TimeUnit.SECONDS).build()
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

    private fun run(promise: Promise, executor: ThreadPoolExecutor = worker, block: () -> Any?) {
        try {
            executor.execute {
                try { promise.resolve(block()) }
                catch (error: Exception) { promise.reject("E_SOURCE", error.message, error) }
            }
        } catch (error: java.util.concurrent.RejectedExecutionException) { promise.reject("E_SOURCE_BUSY", "音源任务繁忙", error) }
    }

    @ReactMethod fun list(promise: Promise) = run(promise) { store.list().toString() }
    @ReactMethod fun selectRole(id: String, promise: Promise) = run(promise) { store.selectRole(id); null }
    @ReactMethod fun queueOrder(input: String, promise: Promise) = run(promise) {
        SourceRuntime.queueOrder(store, JSONObject(input))
    }
    @ReactMethod fun removalPlan(id: String, promise: Promise) = run(promise) { JSONArray(store.removalPlan(id)).toString() }
    @ReactMethod fun pendingRemoval(promise: Promise) = run(promise) {
        NativeEngines(context).reconcile(store)
        JSONArray(store.pendingRemoval()).toString()
    }
    private fun ids(json: String) = JSONArray(json).let { array -> (0 until array.length()).map(array::getString) }
    @ReactMethod fun beginRemoval(id: String, confirmed: String, promise: Promise) = run(promise) {
        store.beginRemoval(id,ids(confirmed))
        null
    }
    @ReactMethod fun finishRemoval(confirmed: String, promise: Promise) = run(promise) {
        store.finishRemoval(ids(confirmed))
        null
    }
    @ReactMethod fun beginExtensionRemoval(id: String, confirmed: String, promise: Promise) = run(promise) {
        store.beginRemoval(id, ids(confirmed), extensionsOnly = true)
        null
    }
    @ReactMethod fun finishExtensionRemoval(confirmed: String, promise: Promise) = run(promise) {
        store.finishExtensionRemoval(ids(confirmed))
        null
    }
    @ReactMethod fun setEnabled(id: String, enabled: Boolean, promise: Promise) = run(promise) {
        store.setEnabled(id,enabled)
        null
    }

    private fun asset(name: String) = context.assets.open(name).bufferedReader().use { it.readText() }
    @ReactMethod fun catalog(promise: Promise) = run(promise) { asset("source-catalog.json") }
    @ReactMethod fun engineCatalog(promise: Promise) = run(promise) { NativeEngines(context).catalog().toString() }
    @ReactMethod fun inspectEngine(id: String, promise: Promise) = run(promise) {
        val candidate = NativeEngines(context).inspect(id)
        JSONObject(stage(candidate, id)).put("systemPermissions",JSONArray(candidate.code)).toString()
    }
    @ReactMethod fun inspectBundled(id: String, promise: Promise) = run(promise) {
        val catalog = JSONArray(asset("source-catalog.json"))
        require((0 until catalog.length()).any { catalog.getJSONObject(it).getString("id") == id }) { "目录中没有此音源" }
        stage(bundle(id), id)
    }
    private fun bundle(id: String): SourceCandidate {
        return SourceCandidate.signed(asset("$id.orp")).copy(origin="apk:$id").also { require(it.id == id) }
    }
    @ReactMethod fun applyDefaults(promise: Promise) = run(promise) {
        for (id in ids(asset("source-defaults.json"))) store.applyDefault(id) { bundle(id) }
        null
    }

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
        prepare(name,text,if (name.endsWith(".ts")) location else "","","","")
    }

    @ReactMethod fun githubRead(url: String, raw: Boolean, promise: Promise) = run(promise, downloads) {
        val accept = if (raw) "application/vnd.github.raw+json" else "application/json"
        github.newCall(Request.Builder().url(url).header("Accept", accept).header("User-Agent","OpenRewind").build()).execute().use {
            val body = requireNotNull(it.body).source()
            require(!body.request(4L * 1024 * 1024 + 1)) { "GitHub 返回的文件超过 4 MiB" }
            JSONObject().put("status",it.code).put("text",body.readUtf8()).toString()
        }
    }

    @ReactMethod fun inspectRemote(name: String, text: String, origin: String, commit: String, blob: String,
        expectedId: String, promise: Promise) = run(promise) { prepare(name,text,origin,commit,blob,expectedId) }

    private fun prepare(name: String, text: String, origin: String, revision: String, blob: String, expectedId: String): String {
        val candidate = when {
            name.endsWith(".ts") -> {
                require(text.toByteArray().size <= 1024*1024) { "音源源码超过 1 MiB" }
                val payload = SourceRuntime.compile(context,text)
                SourceCandidate(payload.getJSONObject("manifest"),payload.getString("code"),"",origin,revision,blob,text)
            }
            name.endsWith(".orp") -> SourceCandidate.signed(text).let {
                it.copy(origin = origin.ifEmpty { it.manifest.optString("updateRepository").lowercase() })
            }
            else -> error("请选择 .ts 或 .orp 文件")
        }
        return stage(candidate, expectedId)
    }

    private fun stage(candidate: SourceCandidate, expectedId: String): String {
        require(expectedId.isEmpty() || candidate.id == expectedId) { "更新包与目标音源身份不符" }
        val migrationOrigin = store.migrationOrigin(candidate)
        val previous = store.checkIdentity(candidate,migrationOrigin != null)
        if (migrationOrigin != null) {
            val declaration = SourceRuntime.compile(context,store.field(candidate.id,"source")).getJSONObject("manifest")
            require(declaration.getString("id") == candidate.id && declaration.optString("migrationSignerSha256") == candidate.signer) { "原来源的源码未声明此签名" }
        }
        val token = UUID.randomUUID().toString()
        pending = token to candidate
        return candidate.summary().put("token", token).apply {
            if (migrationOrigin != null) put("migrationOrigin",migrationOrigin)
            if (previous != null) {
                put("previous",previous)
                put("addedPermissions",store.addedPermissions(candidate,previous))
                if (candidate.source.isNotEmpty()) {
                    put("before",store.field(candidate.id,"source"))
                    put("after",candidate.source)
                }
            }
        }.toString()
    }

    @ReactMethod fun install(token: String, migrate: Boolean, approvedPermissions: String, promise: Promise) = run(promise) {
        val (expected, candidate) = pending ?: error("请重新选择音源")
        require(token == expected) { "待安装音源已改变" }
        pending = null
        val previous = store.checkIdentity(candidate,migrate)
        require(approvedPermissions == store.addedPermissions(candidate,previous).toString()) {
            "请重新确认新增权限"
        }
        if (candidate.origin.startsWith("android-engine:")) {
            val actual = NativeEngines(context).inspect(candidate.id)
            require(actual.origin == candidate.origin && actual.manifest.toString() == candidate.manifest.toString() &&
                actual.signer == candidate.signer && actual.code == candidate.code) { "Android 引擎已改变，请重新确认" }
        } else SourceRuntime.call(candidate.code, null, JSONArray(), AtomicBoolean(),role=candidate.role,
            account=candidate.hasAccount,actions=candidate.hasActions,slotActions=candidate.hasSlotActions)
        store.install(candidate,migrate)
        null
    }

    @ReactMethod fun clearSession(id: String, promise: Promise) = run(promise) {
        store.requireActive(id)
        store.writableDatabase.delete("plugin_data","owner=? AND scope IN ('session','cookies')",arrayOf(id))
        null
    }

    @ReactMethod fun invoke(id: String, method: String, args: String, request: String, promise: Promise) {
        val http = SourceHttp(PluginData(store,id), LocalAudio(context,store,id))
        val cancelled = http.cancelled
        calls[request] = http
        try {
            worker.execute {
                try {
                    check(!cancelled.get()) { "音源请求已取消" }
                    val role = store.field(id,"role")
                    require(role == "source" || role == "extension") { "插件不支持此入口" }
                    val start = SystemClock.elapsedRealtime()
                    val hosts = store.hosts(id, "requestHosts")
                    if (hosts.isNotEmpty()) http.allow(hosts)
                    val account = method == "account"
                    val argsArray = JSONArray(args)
                    if (role == "extension") {
                        extensionCall(JSONObject(store.field(id,"manifest")), method, argsArray)
                    }
                    if (account) {
                        val pages = JSONObject(store.field(id,"manifest")).optJSONArray("pages") ?: JSONArray()
                        require((0 until pages.length()).any { pages.getJSONObject(it).getString("view") == "account" }) { "音源未声明账号页面" }
                    }
                    val result = SourceRuntime.call(store.field(id, "code"), method, argsArray, cancelled, http,
                        role=role,account=account,actions=method=="action",slotActions=method=="slotAction")
                    if (account) JSONObject(result).optString("url").takeIf { it.isNotEmpty() }?.let { SourceNetwork.authorize(hosts,it.toHttpUrl()) }
                    Log.i("RewindSource", "cachedCallMs=${SystemClock.elapsedRealtime()-start} method=$method")
                    check(!cancelled.get()) { "音源请求已取消" }
                    val output = if (method == "resolve") {
                        val url = JSONTokener(result).nextValue() as String
                        PluginMedia.location(store, id, url)
                    } else result
                    promise.resolve(output)
                } catch (error: Exception) {
                    promise.reject("E_SOURCE", "$id/$method: ${error.message}", error)
                }
                finally { calls.remove(request) }
            }
        } catch (error: java.util.concurrent.RejectedExecutionException) {
            calls.remove(request)
            promise.reject("E_SOURCE_BUSY", "音源任务繁忙", error)
        }
    }

    private fun extensionCall(manifest: JSONObject, method: String, args: JSONArray) {
        require(method in setOf("page", "action", "slotAction")) { "未知页面入口" }
        require(args.get(1) == manifest.getString("version")) { "页面版本已改变" }
        if (method == "slotAction") {
            require(args.length() == 3)
            val contributions = manifest.optJSONArray("contributes") ?: JSONArray()
            val item = (0 until contributions.length()).map(contributions::getJSONObject)
                .firstOrNull { it.getString("id") == args.get(0) } ?: error("插槽动作未声明")
            val target = item.getJSONObject("target")
            val owner = target.getString("pluginId")
            store.requireActive(owner)
            val ownerManifest = JSONObject(store.field(owner, "manifest"))
            require(ownerManifest.getString("version") == args.get(2) && ownerManifest.optString("role") == "extension") {
                "插槽拥有者已改变"
            }
            require(ownerManifest.providesSlot(target)) {
                "插槽已撤回或契约版本不兼容"
            }
            return
        }
        require(args.length() == 2)
        val action = if (method == "action") args.getJSONObject(0) else null
        val pageId = if (action != null) action.get("pageId") else args.get(0)
        val page = extensionPage(manifest, pageId)
        if (action == null) return
        val actions = page.optJSONArray("actions") ?: JSONArray()
        require((0 until actions.length()).any { actions.getString(it) == action.get("actionId") }) { "动作未声明" }
    }

    private fun extensionPage(manifest: JSONObject, pageId: Any): JSONObject {
        val pages = manifest.getJSONArray("pages")
        return (0 until pages.length()).map(pages::getJSONObject).firstOrNull { it.getString("id") == pageId }
            ?: error("页面未声明")
    }

    @ReactMethod fun cancel(request: String) { calls[request]?.cancel() }
    override fun invalidate() {
        context.removeActivityEventListener(listener)
        calls.values.forEach { it.cancel() }
        worker.shutdown()
        downloads.shutdown()
        super.invalidate()
    }
}

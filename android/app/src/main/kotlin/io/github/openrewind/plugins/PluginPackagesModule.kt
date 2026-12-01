// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
package io.github.openrewind.plugins

import android.app.Activity
import android.content.Intent
import android.net.Uri
import com.facebook.react.bridge.BaseActivityEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.UiThreadUtil
import io.github.openrewind.BuildConfig
import org.json.JSONArray
import java.io.File
import java.util.concurrent.ArrayBlockingQueue
import java.util.concurrent.RejectedExecutionException
import java.util.concurrent.ThreadPoolExecutor
import java.util.concurrent.TimeUnit

internal class PluginPackagesModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    override fun getName() = "RewindPluginPackages"
    private val worker = ThreadPoolExecutor(1, 1, 0, TimeUnit.SECONDS, ArrayBlockingQueue<Runnable>(16))
    private val store = PluginPackagesStore(File(context.filesDir, "plugins-v1"), ::bundled)
    private var checkedBundled = false
    private var picker: Promise? = null
    private val listener = object : BaseActivityEventListener() {
        override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?) {
            if (requestCode != 4208) return
            picker?.resolve(if (resultCode == Activity.RESULT_OK) data?.data?.toString() else null)
            picker = null
        }
    }

    init { context.addActivityEventListener(listener) }

    private fun run(promise: Promise, action: () -> Any?) {
        try {
            worker.execute {
                try { promise.resolve(action()) }
                catch (error: Exception) { promise.reject("E_PLUGIN_PACKAGE", error.message, error) }
            }
        } catch (error: RejectedExecutionException) {
            promise.reject("E_PLUGIN_BUSY", "插件任务繁忙", error)
        }
    }

    private fun catalogEntries(): JSONArray {
        val entries = context.assets.open("plugins-v1/catalog.json").bufferedReader().use { JSONArray(it.readText()) }
        val ids = mutableSetOf<String>()
        for (index in 0 until entries.length()) {
            val manifest = validatePluginManifest(entries.getJSONObject(index))
            require(ids.add(manifest.getString("id"))) { "默认插件目录包含重复标识" }
        }
        return entries
    }

    private fun bundled(): List<PluginPackage> {
        val entries = catalogEntries()
        val manifests = (0 until entries.length()).map(entries::getJSONObject).associateBy { it.getString("id") }
        val defaults = context.assets.open("plugins-v1/defaults.json").bufferedReader().use { JSONArray(it.readText()) }
        val ids = (0 until defaults.length()).map(defaults::getString)
        require(ids.distinct().size == ids.size) { "默认插件标识重复" }
        return ids.map { id -> loadBundled(requireNotNull(manifests[id]) { "默认插件不在目录中：$id" }) }
    }

    private fun loadBundled(manifest: org.json.JSONObject): PluginPackage {
        val id = manifest.getString("id")
        val candidate = context.assets.open("plugins-v1/$id.orp").bufferedReader().use { PluginPackage.signed(it.readText()) }
        require(manifest.keys().asSequence().all { candidate.manifest.get(it) == manifest.get(it) }) { "随附插件包与目录不一致：$id" }
        return candidate
    }

    @ReactMethod fun list(promise: Promise) = run(promise) {
        if (!checkedBundled && BuildConfig.BUILD_TYPE in setOf("debug", "standalone")) {
            val revisions = context.assets.open("plugins-v1/revisions.json").bufferedReader().use { org.json.JSONObject(it.readText()) }
            val entries by lazy { catalogEntries() }
            store.refreshBundled(revisions) { id ->
                loadBundled((0 until entries.length()).map(entries::getJSONObject).single { it.getString("id") == id })
            }
            checkedBundled = true
        }
        store.list().toString()
    }
    @ReactMethod fun catalog(promise: Promise) = run(promise) { catalogEntries().toString() }
    @ReactMethod fun installBundled(id: String, promise: Promise) = run(promise) {
        val catalog = catalogEntries()
        val manifest = (0 until catalog.length()).map(catalog::getJSONObject).single { it.getString("id") == id }
        store.install(loadBundled(manifest))
        null
    }
    @ReactMethod fun restoreDefaults(promise: Promise) = run(promise) { store.restoreDefaults(); null }
    @ReactMethod fun setEnabled(id: String, enabled: Boolean, promise: Promise) = run(promise) { store.setEnabled(id, enabled); null }
    @ReactMethod fun setConfig(id: String, json: String, promise: Promise) = run(promise) { store.setConfig(id, json); null }
    @ReactMethod fun uninstall(id: String, promise: Promise) = run(promise) { store.uninstall(id); null }

    @ReactMethod fun install(uri: String, promise: Promise) = run(promise) {
        val location = Uri.parse(uri)
        require(location.scheme in setOf("file", "content")) { "请从文件选择器导入插件包" }
        val bytes = requireNotNull(context.contentResolver.openInputStream(location)) { "无法打开插件包" }.use {
            val output = java.io.ByteArrayOutputStream()
            val buffer = ByteArray(8192)
            while (true) {
                val count = it.read(buffer)
                if (count == -1) break
                require(output.size() + count <= MAX_PLUGIN_PACKAGE_BYTES) { "插件包超过 16 MiB" }
                output.write(buffer, 0, count)
            }
            output.toByteArray()
        }
        store.install(PluginPackage.signed(bytes.decodeToString(throwOnInvalidSequence = true))).toString()
    }

    @ReactMethod fun pick(promise: Promise) {
        UiThreadUtil.runOnUiThread {
            try {
                check(picker == null) { "正在选择文件" }
                val activity = requireNotNull(context.currentActivity) { "当前页面不可用" }
                val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*").addCategory(Intent.CATEGORY_OPENABLE)
                activity.startActivityForResult(intent, 4208)
                picker = promise
            } catch (error: Exception) { promise.reject("E_PLUGIN_PICK", error.message, error) }
        }
    }

    override fun invalidate() {
        context.removeActivityEventListener(listener)
        picker?.reject("E_PLUGIN_PICK", "插件运行时已关闭")
        picker = null
        worker.shutdown()
        super.invalidate()
    }
}

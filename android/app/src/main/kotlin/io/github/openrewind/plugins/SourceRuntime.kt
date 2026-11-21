// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
package io.github.openrewind.plugins

import android.content.Context
import android.os.SystemClock
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.atomic.AtomicBoolean

internal object SourceRuntime {
    init { System.loadLibrary("rewind_source") }
    private external fun evaluate(script: ByteArray, cancelled: AtomicBoolean, timeoutMs: Int, http: SourceHttp?): ByteArray

    fun compile(context: Context, source: String): JSONObject {
        val start = SystemClock.elapsedRealtime()
        val compiler = context.assets.open("plugin-compiler.js").bufferedReader().use { it.readText() }
        val script = compiler + "\nJSON.stringify(RewindCompiler.compile(${JSONObject.quote(source)}))"
        val payload = JSONObject(evaluate(script.toByteArray(), AtomicBoolean(), 30_000, null).decodeToString())
        Log.i("RewindSource", "compileMs=${SystemClock.elapsedRealtime() - start}")
        return payload
    }

    fun queueOrder(store: SourceStore, input: JSONObject): String {
        val id = requireNotNull(store.active("queue")) { "请先启用并选择播放队列" }
        val bridge = SourceHttp(PluginData(store, id))
        return call(store.field(id, "code"), "order", JSONArray().put(input), bridge.cancelled, bridge, role = "queue")
    }

    fun call(code: String, method: String?, args: JSONArray, cancelled: AtomicBoolean, http: SourceHttp? = null, role: String = "source", account: Boolean = false, actions: Boolean = false, slotActions: Boolean = false): String {
        val methods = when (role) {
            "queue" -> listOf("order")
            "source" -> if (account) listOf("search","resolve","account") else listOf("search","resolve")
            "extension" -> buildList {
                add("page")
                if (actions) add("action")
                if (slotActions) add("slotAction")
            }
            else -> emptyList()
        }
        require(method == null || method in methods)
        val action = if (method == null) {
            "for(const name of ${JSONArray(methods)}) if(typeof source?.[name] !== 'function') throw Error('插件缺少入口 '+name); return true;"
        } else if (role == "queue") {
            "return JSON.stringify(await source.order(($args)[0], {storage:host.storage, references:host.references}));"
        } else if (role == "extension") {
            "return JSON.stringify(await source.$method(($args)[0], {get:url => host.get(url), storage:host.storage}));"
        } else {
            "const args = $args; return JSON.stringify(await source.$method(args[0], args[1], host));"
        }
        val script = """
            (async () => {
              const module = {exports:{}};
              const namespace = scope => {
                const access = (op, key, value) => {
                  const response = JSON.parse(__rewindStorage(JSON.stringify([scope, op, key, value])));
                  if (response.error) throw Error(response.error);
                  return response.value;
                };
                return {get: key => access('get',key), set: (key,value) => access('set',key,value), delete: key => access('delete',key)};
              };
              const localAudio = {search(query, cursor = "0") {
                const result = JSON.parse(__rewindStorage(JSON.stringify(["localAudio",query,cursor])));
                if (result.error) throw Error(result.error);
                return result.value;
              }};
              const host = {localAudio, storage: namespace('storage'), session: namespace('session'), references: namespace('references'), async get(url, options) {
                if (typeof __rewindHttpGet !== 'function') throw Error('音源未获准发送网络请求');
                const response = JSON.parse(__rewindHttpGet(JSON.stringify([url, options?.session === true])));
                if (response.error) throw Error(response.error);
                return response;
              }};
              (function(module,exports){ $code
              })(module,module.exports);
              const source = module.exports.default;
              $action
            })()
        """.trimIndent()
        val result = evaluate(script.toByteArray(), cancelled, if (http == null || role == "queue") 3_000 else 12_000, http)
        require(role != "extension" || result.size <= 64 * 1024) { "页面结果超过 64 KiB" }
        return result.decodeToString()
    }
}

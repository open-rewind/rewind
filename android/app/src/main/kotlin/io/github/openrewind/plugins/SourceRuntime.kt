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
    private external fun evaluate(script: ByteArray, cancelled: AtomicBoolean, timeoutMs: Int): ByteArray

    fun compile(context: Context, source: String): JSONObject {
        val start = SystemClock.elapsedRealtime()
        val compiler = context.assets.open("plugin-compiler.js").bufferedReader().use { it.readText() }
        val script = compiler + "\nJSON.stringify(RewindCompiler.compile(${JSONObject.quote(source)}))"
        val payload = JSONObject(evaluate(script.toByteArray(), AtomicBoolean(), 30_000).decodeToString())
        Log.i("RewindSource", "compileMs=${SystemClock.elapsedRealtime() - start}")
        return payload
    }

    fun call(code: String, method: String?, args: JSONArray, cancelled: AtomicBoolean): String {
        require(method == null || method == "search" || method == "resolve")
        val action = if (method == null) {
            "if (typeof source?.search !== 'function' || typeof source?.resolve !== 'function') throw Error('音源缺少 search 或 resolve'); return true;"
        } else {
            "return JSON.stringify(await source.$method(...$args));"
        }
        val script = """
            (async () => {
              const module = {exports:{}};
              (function(module,exports){ $code
              })(module,module.exports);
              const source = module.exports.default;
              $action
            })()
        """.trimIndent()
        return evaluate(script.toByteArray(), cancelled, 3_000).decodeToString()
    }
}

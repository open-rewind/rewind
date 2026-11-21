// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
package io.github.openrewind.plugins

import androidx.test.platform.app.InstrumentationRegistry
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test
import java.io.IOException
import java.util.concurrent.atomic.AtomicBoolean

class SourceBoundaryTest {
    private fun call(code: String) = SourceRuntime.call(code, "search", JSONArray(), AtomicBoolean())

    @Test fun callsHaveSeparateGlobalsAndNoAmbientNetworkOrHostBridge() {
        call("globalThis.privateValue = 123; exports.default = {search: () => true}")
        val result = call("""
            exports.default = { search() {
                return [typeof privateValue, typeof fetch, typeof require, typeof NativeModules,
                    typeof XMLHttpRequest, typeof document, typeof process, typeof std, typeof os]
            } }
        """.trimIndent())
        assertEquals(List(9) { "undefined" }, JSONArray(result).let { a -> (0 until a.length()).map(a::getString) })
    }

    @Test fun authorizationUsesTheCallingSourceAndRejectsIdentityChanges() {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        val store = SourceStore(context, database = null)
        fun candidate(id: String, host: String) = SourceCandidate(JSONObject()
            .put("id", id).put("name", "音源").put("version", "1.0.0").put("apiVersion", 1)
            .put("permissions", JSONObject().put("mediaHosts", JSONArray().put(host))), "exports.default={}", "")
        val first = candidate("test.first", "first.example")
        val second = candidate("test.second", "second.example")
        try {
            store.install(first)
            store.install(second)
            PluginMedia.location(store, first.id, "https://first.example/music")
            assertThrows(IOException::class.java) { PluginMedia.location(store, second.id, "https://first.example/music") }
            assertThrows(IOException::class.java) { PluginMedia.location(store, first.id, "http://first.example/music") }
            assertThrows(IllegalArgumentException::class.java) { store.install(first.copy(signer = "different", code = "changed")) }
            assertEquals(first.code, store.field(first.id, "code"))
        } finally { store.close() }
    }

    @Test fun scriptHttpChecksPermissionBeforeConnecting() {
        val http = SourceHttp().apply { allow(setOf("allowed.example")) }
        val code = "exports.default = {async search(query, cursor, host) { return await host.get(query) } }"
        val error = assertThrows(IllegalArgumentException::class.java) {
            SourceRuntime.call(code, "search", JSONArray().put("https://other.example/query"), http.cancelled, http)
        }
        org.junit.Assert.assertTrue(error.message.orEmpty().contains("未获准"))
    }

    @Test fun publicApiReadsThroughTheGrantedHost() {
        val url = InstrumentationRegistry.getArguments().getString("onlineUrl")
        org.junit.Assume.assumeNotNull(url)
        val http = SourceHttp().apply { allow(setOf("api.github.com")) }
        val result = SourceRuntime.call(
            "exports.default = { async search(url, cursor, host) { const response = await host.get(url); return JSON.parse(response.text).full_name } }",
            "search", JSONArray().put(url), http.cancelled, http)
        assertEquals("\"open-rewind/rewind\"", result)
    }
}

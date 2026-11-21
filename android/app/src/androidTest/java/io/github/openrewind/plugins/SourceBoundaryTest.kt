// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
package io.github.openrewind.plugins

import androidx.test.platform.app.InstrumentationRegistry
import org.json.JSONArray
import org.json.JSONObject
import android.util.Base64
import java.security.KeyPairGenerator
import java.security.Signature
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test
import java.io.IOException
import java.util.concurrent.atomic.AtomicBoolean
import okhttp3.HttpUrl.Companion.toHttpUrl

class SourceBoundaryTest {
    @Test fun updatePermissionReviewDistinguishesNewDomainsFromNarrowedDomains() {
        fun candidate(version: String, permissions: String) = SourceCandidate(JSONObject()
            .put("id","test.permissions").put("name","Permissions").put("apiVersion",1)
            .put("version",version).put("permissions",JSONObject(permissions)), "exports.default={}", "test-signer")
        val installed = candidate("1.0.0", """{"mediaHosts":["*.example.org"],"requestHosts":["api.example.org"]}""")
        val updated = candidate("1.1.0", """{"mediaHosts":["cdn.example.org","example.org"],"requestHosts":["api.example.org","new.example.org"],"storage":true}""")
        val store = SourceStore(InstrumentationRegistry.getInstrumentation().targetContext, database = null)
        try {
            assertEquals(0,store.addedPermissions(installed,null).length())
            store.install(installed)
            val additions = store.addedPermissions(updated,store.checkIdentity(updated))
            assertEquals(3,additions.length())
            assertEquals("example.org",additions.getJSONArray("mediaHosts").getString(0))
            assertEquals("new.example.org",additions.getJSONArray("requestHosts").getString(0))
            assertEquals(true,additions.getBoolean("storage"))
            assertEquals(installed.manifest.toString(),store.field(installed.id,"manifest"))
        } finally { store.close() }
    }

    @Test fun declaredSlotVersionsKeepTheOriginalStringFormatAndRejectDuplicates() {
        assertEquals(mapOf("old" to 1, "new" to 2),
            JSONObject("""{"slots":["old",{"id":"new","version":2}]}""").extensionSlots())
        assertEquals(1,JSONObject().slotVersion())
        assertThrows(IllegalArgumentException::class.java) {
            JSONObject("""{"slots":["one",{"id":"one","version":2}]}""").extensionSlots()
        }
        assertThrows(IllegalArgumentException::class.java) {
            JSONObject("""{"slots":[{"id":"one","version":0}]}""").extensionSlots()
        }
    }

    @Test fun mediaWildcardMatchesOnlySubdomainsOfDeclaredSite() {
        val hosts = setOf("*.music.126.net")
        SourceNetwork.authorize(hosts,"https://m701.music.126.net/a".toHttpUrl())
        for (name in listOf("music.126.net","notmusic.126.net","music.126.net.example.org"))
            assertThrows(IOException::class.java) { SourceNetwork.authorize(hosts,"https://$name/a".toHttpUrl()) }
    }
    private fun call(code: String) = SourceRuntime.call(code, "search", JSONArray(), AtomicBoolean())

    @Test fun bundledCatalogInstallsAndSearchesOffline() {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        fun asset(name: String) = context.assets.open(name).bufferedReader().use { it.readText() }
        val id = "org.openrewind.media-sample"
        val catalog = JSONArray(asset("source-catalog.json"))
        val manifest = (0 until catalog.length()).map(catalog::getJSONObject).single { it.getString("id") == id }
        val candidate = SourceCandidate.signed(asset("$id.orp")).copy(origin="apk:$id")
        assertEquals(manifest.toString(),candidate.manifest.toString())
        val store = SourceStore(context, database = null)
        try {
            store.install(candidate)
            val page = SourceRuntime.call(store.field(id, "code"), "search", JSONArray().put("Jazz"), AtomicBoolean())
            assertEquals("jazz", JSONObject(page).getJSONArray("tracks").getJSONObject(0).getString("id"))
            assertThrows(IllegalArgumentException::class.java) { store.install(candidate.copy(origin = "", signer = "")) }
        } finally { store.close() }
    }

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
            assertThrows(IllegalArgumentException::class.java) { PluginMedia.location(store, first.id, "local-audio:1") }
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

    @Test fun changedPackageFailsSignatureVerificationAndKeepsInstalledVersion() {
        val keys = KeyPairGenerator.getInstance("RSA").apply { initialize(2048) }.generateKeyPair()
        fun encode(bytes: ByteArray) = Base64.encodeToString(bytes, Base64.NO_WRAP)
        val declaration = JSONObject("""{"id":"test.signed","name":"测试","version":"1.0.0","apiVersion":1,"permissions":{"mediaHosts":[]}}""")
        val payload = JSONObject().put("manifest", declaration).put("code", "exports.default={}").toString().toByteArray()
        val signature = Signature.getInstance("SHA256withRSA").run { initSign(keys.private); update(payload); sign() }
        val envelope = JSONObject().put("format",1).put("payload",encode(payload)).put("publicKey",encode(keys.public.encoded)).put("signature",encode(signature))
        val candidate = SourceCandidate.signed(envelope.toString())
        val store = SourceStore(InstrumentationRegistry.getInstrumentation().targetContext, database = null)
        try {
            store.install(candidate)
            envelope.put("payload",encode(payload + 32.toByte()))
            assertThrows(IllegalArgumentException::class.java) { SourceCandidate.signed(envelope.toString()) }
            assertEquals(candidate.code,store.field(candidate.id,"code"))
        } finally { store.close() }
    }
}

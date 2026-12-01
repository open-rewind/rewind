// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
package io.github.openrewind.plugins

import android.util.AtomicFile
import android.util.Base64
import androidx.test.platform.app.InstrumentationRegistry
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test
import java.io.File
import java.security.KeyPair
import java.security.KeyPairGenerator
import java.security.Signature
import java.util.UUID

class PluginPackagesTest {
    private val keys = KeyPairGenerator.getInstance("RSA").apply { initialize(2048) }.generateKeyPair()
    private fun encode(bytes: ByteArray) = Base64.encodeToString(bytes, Base64.NO_WRAP)
    private fun envelope(version: String = "1.0.0", key: KeyPair = keys, code: Any = "exports.apply = () => {};"): String {
        val manifest = JSONObject().put("id", "test.complete").put("name", "完整插件")
            .put("version", version).put("apiVersion", 1)
        val payload = JSONObject().put("manifest", manifest).put("code", code).toString().toByteArray()
        val signature = Signature.getInstance("SHA256withRSA").run { initSign(key.private); update(payload); sign() }
        return JSONObject().put("format", 1).put("publicKey", encode(key.public.encoded))
            .put("payload", encode(payload)).put("signature", encode(signature)).toString()
    }

    private fun withStore(defaults: () -> List<PluginPackage> = { emptyList() }, action: (PluginPackagesStore, File) -> Unit) {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        val directory = File(context.cacheDir, "plugin-package-test-${UUID.randomUUID()}")
        try { action(PluginPackagesStore(directory, defaults), directory) }
        finally { directory.deleteRecursively() }
    }

    @Test fun invalidSignatureAndMalformedPayloadKeepInstalledCode() = withStore { store, _ ->
        store.install(PluginPackage.signed(envelope()))
        val damaged = JSONObject(envelope("2.0.0"))
        val payload = Base64.decode(damaged.getString("payload"), Base64.DEFAULT)
        damaged.put("payload", encode(payload + 32.toByte()))
        assertThrows(IllegalArgumentException::class.java) { store.install(PluginPackage.signed(damaged.toString())) }
        assertThrows(IllegalArgumentException::class.java) { store.install(PluginPackage.signed(envelope(code = 42))) }
        assertEquals("1.0.0", store.list().getJSONObject(0).getJSONObject("manifest").getString("version"))
    }

    @Test fun updateRequiresOriginalSignerAndPreservesConfigAndDisabledState() = withStore { store, _ ->
        store.install(PluginPackage.signed(envelope()))
        store.setConfig("test.complete", """{"volume":0.3}""")
        store.setEnabled("test.complete", false)
        val other = KeyPairGenerator.getInstance("RSA").apply { initialize(2048) }.generateKeyPair()
        assertThrows(IllegalArgumentException::class.java) { store.install(PluginPackage.signed(envelope("2.0.0", other))) }
        store.install(PluginPackage.signed(envelope("2.0.0")))
        val record = store.list().getJSONObject(0)
        assertEquals("2.0.0", record.getJSONObject("manifest").getString("version"))
        assertEquals(false, record.getBoolean("enabled"))
        assertEquals(0.3, record.getJSONObject("config").getDouble("volume"), 0.0)
    }

    @Test fun uninstallPersistsAndRestoreDefaultsKeepsNewerCode() {
        val defaults = { listOf(PluginPackage.signed(envelope())) }
        withStore(defaults) { store, directory ->
            assertEquals(1, store.list().length())
            store.uninstall("test.complete")
            val reopened = PluginPackagesStore(directory, defaults)
            assertEquals(0, reopened.list().length())
            reopened.restoreDefaults()
            assertEquals(1, reopened.list().length())
            reopened.install(PluginPackage.signed(envelope("2.0.0")))
            reopened.setEnabled("test.complete", false)
            reopened.restoreDefaults()
            val record = reopened.list().getJSONObject(0)
            assertEquals("2.0.0", record.getJSONObject("manifest").getString("version"))
            assertEquals(true, record.getBoolean("enabled"))
        }
    }

    @Test fun interruptedAtomicWriteRestoresPreviousRecord() = withStore { store, directory ->
        store.install(PluginPackage.signed(envelope()))
        val file = AtomicFile(File(directory, "test.complete.json"))
        file.startWrite().use { it.write("{incomplete".toByteArray()) }
        val record = PluginPackagesStore(directory) { emptyList() }.list().getJSONObject(0)
        assertEquals("1.0.0", record.getJSONObject("manifest").getString("version"))
    }

    @Test fun developmentRefreshReplacesChangedBundledCodeOnceAndRespectsUninstall() = withStore { store, directory ->
        val original = PluginPackage.signed(envelope())
        val bundled = PluginPackage.signed(envelope(code = "exports.changed = true;"))
        val id = original.id
        store.install(original)
        store.setConfig(id, """{"volume":0.3}""")
        store.setEnabled(id, false)
        val revisions = JSONObject().put(id, "build-a")
        store.refreshBundled(revisions) { bundled }
        val record = store.list().getJSONObject(0)
        assertEquals(bundled.code, record.getString("code"))
        assertEquals(false, record.getBoolean("enabled"))
        assertEquals(0.3, record.getJSONObject("config").getDouble("volume"), 0.0)
        store.install(original)
        val reopened = PluginPackagesStore(directory) { emptyList() }
        reopened.refreshBundled(revisions) { error("同一随附包不应重复读取") }
        assertEquals(original.code, reopened.list().getJSONObject(0).getString("code"))
        val other = KeyPairGenerator.getInstance("RSA").apply { initialize(2048) }.generateKeyPair()
        reopened.refreshBundled(JSONObject().put(id, "build-b")) { PluginPackage.signed(envelope(key = other)) }
        assertEquals(original.code, reopened.list().getJSONObject(0).getString("code"))
        reopened.uninstall(id)
        reopened.refreshBundled(JSONObject().put(id, "build-c")) { error("不应恢复已卸载的插件") }
        assertEquals(0, reopened.list().length())
    }
}

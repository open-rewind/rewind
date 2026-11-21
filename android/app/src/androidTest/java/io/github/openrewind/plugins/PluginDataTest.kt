// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
package io.github.openrewind.plugins

import androidx.test.platform.app.InstrumentationRegistry
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test
import java.util.UUID
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.Cookie

class PluginDataTest {
    private val context = InstrumentationRegistry.getInstrumentation().targetContext
    private fun candidate(id: String, vararg dependencies: String) = SourceCandidate(JSONObject()
        .put("id", id).put("name", id).put("version","1.0.0").put("apiVersion",1)
        .put("requires",JSONArray(dependencies.toList())).put("permissions",JSONObject().put("storage",true)
            .put("mediaHosts",JSONArray()).put("references",true)), "exports.default = {}", "")

    private fun extension(id: String, pages: JSONArray, required: JSONArray = JSONArray(), version: String = "1.0.0") =
        SourceCandidate(JSONObject().put("id",id).put("name",id).put("role","extension").put("version",version)
            .put("apiVersion",2).put("pages",pages).put("requiresSlots",required)
            .put("permissions",JSONObject().put("storage",true).put("mediaHosts",JSONArray())),
            "exports.default={page(){ return {text:'page'} }}","ab".repeat(32))

    private fun pages() = JSONArray().put(JSONObject().put("id","page").put("title","Page"))

    @Test fun storageIsBoundToCallerAndUpgradesKeepData() {
        val db = SourceStore(context,null)
        try {
            val a = candidate("tests.first")
            val b = candidate("tests.second")
            db.install(a)
            db.install(b)
            fun run(id: String, action: String): String {
                val host = SourceHttp(PluginData(db,id))
                return SourceRuntime.call("exports.default={search(q,c,h){ $action }}","search",JSONArray(),host.cancelled,host)
            }
            run(a.id,"h.storage.set('k','one'); return true")
            assertEquals("null",run(b.id,"return h.storage.get('k')"))
            assertThrows(IllegalArgumentException::class.java) { run(a.id,"return h.session.get('k')") }
            db.setEnabled(a.id,false)
            assertThrows(IllegalArgumentException::class.java) { run(a.id,"return h.storage.get('k')") }
            db.install(a.copy(code="exports.default={updated:true}"))
            db.setEnabled(a.id,true)
            assertEquals("\"one\"",run(a.id,"return h.storage.get('k')"))
        } finally { db.close() }
    }

    @Test fun cookiesStayWithApprovedPluginHostAndPath() {
        val db = SourceStore(context,null)
        try {
            fun owner(id: String, session: Boolean): PluginData {
                val entry = candidate(id)
                entry.manifest.getJSONObject("permissions").put("session",session)
                db.install(entry)
                return PluginData(db,id)
            }
            val data = owner("tests.account",true)
            val first = SourceCookies(data)
            val url = "https://a.example.org/login".toHttpUrl()
            first.saveFromResponse(url,listOf(Cookie.parse(url,"account=fixture; Domain=example.org; Path=/login; HttpOnly; Secure")!!))
            assertEquals("fixture",SourceCookies(data).loadForRequest(url).single().value)
            assertTrue(first.loadForRequest("https://b.example.org/login".toHttpUrl()).isEmpty())
            assertTrue(first.loadForRequest("https://a.example.org/other".toHttpUrl()).isEmpty())
            assertTrue(SourceCookies(owner("tests.other",true)).loadForRequest(url).isEmpty())
            assertThrows(IllegalArgumentException::class.java) { SourceCookies(owner("tests.denied",false)).loadForRequest(url) }
            assertThrows(IllegalArgumentException::class.java) { data.access(JSONArray(listOf("cookies","get",url.host))) }
            first.saveFromResponse(url,listOf(Cookie.parse(url,"account=; Domain=example.org; Path=/login; Max-Age=0")!!))
            assertTrue(first.loadForRequest(url).isEmpty())
        } finally { db.close() }
    }

    @Test fun removedDefaultRequiresManualReinstall() {
        val db = SourceStore(context,null)
        val source = candidate("tests.default")
        try {
            db.applyDefault(source.id) { source }
            val plan = db.removalPlan(source.id)
            db.beginRemoval(source.id,plan)
            db.finishRemoval(plan)
            db.applyDefault(source.id) { error("已卸载的预装插件不能自动重装") }
            assertEquals(0,db.list().length())
            db.install(source)
            assertEquals(1,db.list().length())
        } finally { db.close() }
    }

    @Test fun switchingQueueRunsOnlySelectedOrderWithoutSharingTrackMetadata() {
        val db = SourceStore(context,null)
        try {
            fun queue(id: String,reverse: Boolean): SourceCandidate {
                val manifest = candidate(id).manifest.put("role","queue")
                val suffix = if (reverse) ".reverse()" else ""
                return SourceCandidate(manifest, "exports.default={order(input){return input.keys.map((_,i)=>i)$suffix}}","")
            }
            val first = queue("tests.normal",false)
            val second = queue("tests.reverse",true)
            db.install(first)
            db.install(second)
            assertEquals(first.id,db.active("queue"))
            db.selectRole(second.id)
            val input = JSONObject().put("keys",JSONArray(listOf("test:a","test:b","test:c")))
            assertEquals("[2,1,0]",SourceRuntime.queueOrder(db,input))
            db.setEnabled(second.id,false)
            assertNull(db.active("queue"))
            db.selectRole(first.id)
            assertEquals(first.id,db.active("queue"))
        } finally { db.close() }
    }

    @Test fun queueRetainsItsOwnReferencesWhenSwitchingRoles() {
        val db = SourceStore(context, null)
        val target = candidate("tests.track")
        try {
            db.install(target)
            val code = """exports.default = {order(input,host){
                if(Object.keys(host).sort().join(',') !== 'references,storage') throw Error('队列授权错误');
                if(input.mode === 'random') host.references.set('queue',[{plugin:'tests.track',id:'track-1'}]);
                return host.references.get('queue').some(item => item.id === 'track-1') ? [1,0] : [0,1];
            }}"""
            for (id in listOf("tests.queue-a","tests.queue-b")) {
                val manifest = candidate(id).manifest.put("role","queue")
                    .put("permissions", JSONObject().put("mediaHosts",JSONArray()).put("references",true))
                db.install(SourceCandidate(manifest,code,""))
            }
            val input = JSONObject().put("keys",JSONArray(listOf("plugin:tests.track:track-1","plugin:tests.track:track-2")))
                .put("mode","random").put("random",JSONArray(listOf(1,0)))
            assertEquals("[1,0]",SourceRuntime.queueOrder(db,input))
            input.put("mode","list")
            db.selectRole("tests.queue-b")
            assertEquals("[0,1]",SourceRuntime.queueOrder(db,input))
            db.selectRole("tests.queue-a")
            assertEquals("[1,0]",SourceRuntime.queueOrder(db,input))
            db.beginRemoval(target.id, db.removalPlan(target.id))
            db.finishRemoval(db.pendingRemoval())
            assertEquals("[0,1]",SourceRuntime.queueOrder(db,input))
        } finally { db.close() }
    }

    @Test fun pendingRemovalSurvivesRestartAndCleansDisabledOwnersInOrder() {
        val name = "plugin-test-" + UUID.randomUUID() + ".db"
        val a = candidate("tests.source")
        val b = candidate("tests.page",a.id)
        val c = candidate("tests.child",b.id)
        val owner = candidate("tests.list")
        var db = SourceStore(context,name)
        try {
            for (candidate in listOf(a,b,c,owner)) db.install(candidate)
            assertThrows(IllegalArgumentException::class.java) { db.install(candidate(a.id,c.id)) }
            val refs = JSONArray()
            for ((target,id) in listOf(owner.id to "x",a.id to "y",owner.id to "z", b.id to "w"))
                refs.put(JSONObject().put("plugin",target).put("id",id))
            PluginData(db,owner.id).access(JSONArray().put("references").put("set").put("tracks").put(refs))
            db.setEnabled(owner.id,false)
            val plan = listOf(a.id,b.id,c.id).sorted()
            assertEquals(plan,db.removalPlan(a.id))
            db.beginRemoval(a.id,plan)
            db.close()
            db = SourceStore(context,name)
            assertThrows(IllegalArgumentException::class.java) { db.requireActive(a.id) }
            assertEquals(plan,db.pendingRemoval())
            db.finishRemoval(plan)
            db.install(a)
            db.setEnabled(owner.id,true)
            val kept = PluginData(db,owner.id).access(JSONArray().put("references").put("get").put("tracks")) as JSONArray
            assertEquals(listOf("x","z"),(0 until kept.length()).map { kept.getJSONObject(it).getString("id") })
        } finally { db.close(); context.deleteDatabase(name) }
    }

    @Test fun extensionRemovalBlocksUpdatesAndRecoversWithoutClearingIndependentData() {
        val database = "plugin-test-" + UUID.randomUUID() + ".db"
        val owner = extension("tests.station",pages())
        val independent = extension("tests.notes",pages())
        val legacy = candidate("tests.legacy")
        var db = SourceStore(context,database)
        fun write(id: String) = PluginData(db,id).access(JSONArray(listOf("storage","set","saved",id)))
        fun read(id: String) = PluginData(db,id).access(JSONArray(listOf("storage","get","saved")))
        val plan = listOf(owner.id)
        try {
            for (entry in listOf(owner,independent,legacy)) {
                db.install(entry)
                write(entry.id)
            }
            val dependent = candidate("tests.consumer",owner.id)
            db.install(dependent)
            assertThrows(IllegalArgumentException::class.java) {
                db.beginRemoval(owner.id,db.removalPlan(owner.id),extensionsOnly = true)
            }
            assertEquals(owner.id,read(owner.id))
            db.beginRemoval(dependent.id,listOf(dependent.id))
            db.finishRemoval(listOf(dependent.id))

            db.beginRemoval(owner.id,plan,extensionsOnly = true)
            assertThrows(IllegalArgumentException::class.java) { db.install(owner) }
            assertThrows(IllegalArgumentException::class.java) { write(owner.id) }
            assertThrows(IllegalArgumentException::class.java) { db.finishExtensionRemoval(plan + legacy.id) }
            assertEquals(plan,db.pendingRemoval())
            db.close()
            db = SourceStore(context,database)
            db.finishRemoval(db.pendingRemoval())
            db.install(owner)
            assertEquals(JSONObject.NULL,read(owner.id))
            assertEquals(independent.id,read(independent.id))
            assertEquals(legacy.id,read(legacy.id))
            db.beginRemoval(owner.id,plan,extensionsOnly = true)
            db.finishExtensionRemoval(plan)
            assertTrue(db.pendingRemoval().isEmpty())
        } finally { db.close(); context.deleteDatabase(database) }
    }

    @Test fun hardSlotDependenciesGuardInstallUpgradeAndConfirmedRemoval() {
        fun ownerPages(major: Int) = pages().also { pages ->
            pages.getJSONObject(0).put("slots",JSONArray().put(JSONObject().put("id","actions").put("version",major)))
        }
        val target = JSONObject().put("pluginId","tests.owner").put("pageId","page").put("slotId","actions").put("version",2)
        val old = extension("tests.owner",ownerPages(1))
        val provider = extension(old.id,ownerPages(2),version="2.0.0")
        val consumer = extension("tests.consumer",ownerPages(2),JSONArray().put(target))
        val db = SourceStore(context,null)
        try {
            db.install(old)
            assertThrows(IllegalArgumentException::class.java) { db.install(consumer) }
            db.install(provider)
            db.install(consumer)
            val incompatible = extension(old.id,ownerPages(3),version="3.0.0")
            assertThrows(IllegalArgumentException::class.java) { db.install(incompatible) }
            assertEquals(provider.manifest.toString(),db.field(old.id,"manifest"))
            val cycle = extension(old.id,ownerPages(2),
                JSONArray().put(JSONObject(target.toString()).put("pluginId",consumer.id)),version="3.0.0")
            assertThrows(IllegalArgumentException::class.java) { db.install(cycle) }
            assertThrows(IllegalArgumentException::class.java) {
                db.beginRemoval(old.id,listOf(old.id),extensionsOnly = true)
            }
            val plan = listOf(consumer.id,old.id)
            assertEquals(plan,db.removalPlan(old.id))
            db.beginRemoval(old.id,plan,extensionsOnly = true)
            db.finishExtensionRemoval(plan)
            assertEquals(0,db.list().length())
        } finally { db.close() }
    }

    @Test fun migrationBindsOriginalFingerprintAndClearsOnlySession() {
        val db = SourceStore(context,null)
        val signer = "ab".repeat(32)
        try {
            val original = candidate("tests.source").let {
                it.manifest.put("migrationSignerSha256", signer)
                it.manifest.getJSONObject("permissions").put("session",true)
                it.copy(origin="content://documents/music.ts",source="approved source")
            }
            db.install(original)
            db.install(candidate("tests.list",original.id))
            fun access(scope: String, op: String, value: String = "") =
                PluginData(db,original.id).access(JSONArray().put(scope).put(op).put("k").put(value))
            access("storage","set","kept")
            access("session","set","old account")
            val signed = original.copy(code="new signed code",signer=signer,source="",origin="")
            assertThrows(IllegalArgumentException::class.java) { db.install(signed) }
            assertThrows(IllegalArgumentException::class.java) { db.install(signed.copy(signer="cd".repeat(32)),true) }
            assertEquals("old account",access("session","get"))
            db.install(signed,true)
            assertEquals("kept",access("storage","get"))
            assertEquals(JSONObject.NULL,access("session","get"))
            assertEquals(listOf("tests.list","tests.source"),db.removalPlan(original.id))
            assertThrows(IllegalArgumentException::class.java) { db.install(original) }
            access("session","set","reauthorized")
            assertEquals("reauthorized",access("session","get"))
        } finally { db.close() }
    }
}

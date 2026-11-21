// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
package io.github.openrewind.plugins

import androidx.test.platform.app.InstrumentationRegistry
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test
import java.util.UUID

class PluginDataTest {
    private val context = InstrumentationRegistry.getInstrumentation().targetContext
    private fun candidate(id: String, vararg dependencies: String) = SourceCandidate(JSONObject()
        .put("id", id).put("name", id).put("version","1.0.0").put("apiVersion",1)
        .put("requires",JSONArray(dependencies.toList())).put("permissions",JSONObject().put("storage",true)
            .put("mediaHosts",JSONArray()).put("references",true)), "exports.default = {}", "")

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
}

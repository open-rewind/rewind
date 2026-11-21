// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
package io.github.openrewind.plugins

import android.content.ContentValues
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteStatement
import org.json.JSONArray
import org.json.JSONObject

internal fun SQLiteDatabase.createPluginData() {
    execSQL("ALTER TABLE sources ADD COLUMN enabled INTEGER NOT NULL DEFAULT 1")
    execSQL("ALTER TABLE sources ADD COLUMN removing INTEGER NOT NULL DEFAULT 0")
    execSQL("CREATE TABLE plugin_data(owner TEXT NOT NULL REFERENCES sources(id) ON DELETE CASCADE, scope TEXT NOT NULL, name TEXT NOT NULL, value TEXT NOT NULL, PRIMARY KEY(owner,scope,name))")
    execSQL("CREATE TABLE plugin_refs(owner TEXT NOT NULL REFERENCES sources(id) ON DELETE CASCADE, name TEXT NOT NULL, ordinal INTEGER NOT NULL, target TEXT NOT NULL REFERENCES sources(id) ON DELETE CASCADE, resource TEXT NOT NULL, PRIMARY KEY(owner,name,ordinal))")
    execSQL("CREATE INDEX plugin_refs_target ON plugin_refs(target)")
    execSQL("CREATE TABLE plugin_deps(owner TEXT NOT NULL REFERENCES sources(id) ON DELETE CASCADE, target TEXT NOT NULL REFERENCES sources(id) ON DELETE CASCADE, PRIMARY KEY(owner,target))")
    execSQL("CREATE INDEX plugin_deps_target ON plugin_deps(target)")
}

internal inline fun <T> SQLiteDatabase.atomic(action: () -> T): T {
    beginTransaction()
    try { return action().also { setTransactionSuccessful() } } finally { endTransaction() }
}

private fun SourceStore.ids(sql: String, args: Array<String>? = null): List<String> =
    readableDatabase.rawQuery(sql, args).use { cursor ->
        buildList { while (cursor.moveToNext()) add(cursor.getString(0)) }
    }

internal fun SourceStore.requireActive(id: String) {
    require(ids("SELECT id FROM sources WHERE id=? AND enabled=1 AND removing=0", arrayOf(id)).isNotEmpty()) { "插件未启用：$id" }
}

internal fun SourceStore.removalPlan(id: String): List<String> = ids("""
    WITH RECURSIVE affected(id) AS (
      SELECT id FROM sources WHERE id=? UNION SELECT d.owner FROM plugin_deps d JOIN affected a ON d.target=a.id
    ) SELECT id FROM affected ORDER BY id
""".trimIndent(), arrayOf(id))

internal fun SourceStore.dependencies(candidate: SourceCandidate): List<String> {
    val required = candidate.manifest.optJSONArray("requires") ?: JSONArray()
    val slots = candidate.manifest.objectList("requiresSlots")
    if (required.length() == 0 && slots.isEmpty()) return emptyList()
    val downstream = removalPlan(candidate.id).toSet()
    val direct = (0 until required.length()).map {
        val target = required.get(it) as String
        require(target != candidate.id && target !in downstream) { "插件依赖形成循环" }
        requireActive(target)
        target
    }.also { require(it.distinct().size == it.size) { "插件依赖重复" } }
    val slotOwners = slots.map { slot ->
        val target = slot.getString("pluginId")
        require(target != candidate.id && target !in downstream) { "插件依赖形成循环" }
        requireActive(target)
        val manifest = JSONObject(field(target,"manifest"))
        require(manifest.providesSlot(slot)) {
            "缺少必需插槽：$target/${slot.getString("pageId")}/${slot.getString("slotId")}@${slot.slotVersion()}"
        }
        target
    }
    return (direct + slotOwners).distinct()
}

internal fun SourceStore.checkRequiredSlots(candidate: SourceCandidate) {
    if (candidate.role != "extension") return
    val consumers = ids("SELECT owner FROM plugin_deps WHERE target=? ORDER BY owner", arrayOf(candidate.id))
    for (owner in consumers) {
        val required = JSONObject(field(owner,"manifest")).objectList("requiresSlots")
        for (target in required) {
            if (target.getString("pluginId") != candidate.id) continue
            require(candidate.manifest.providesSlot(target)) {
                "$owner 仍需要插槽 ${target.getString("pageId")}/${target.getString("slotId")}@${target.slotVersion()}"
            }
        }
    }
}

internal fun SourceStore.setEnabled(id: String, enabled: Boolean) = writableDatabase.atomic {
    val db = writableDatabase
    if (enabled) {
        ids("SELECT target FROM plugin_deps WHERE owner=?", arrayOf(id)).forEach(::requireActive)
    } else {
        require(ids("SELECT d.owner FROM plugin_deps d JOIN sources s ON d.owner=s.id WHERE d.target=? AND s.enabled=1", arrayOf(id)).isEmpty()) { "请先停用依赖此插件的插件" }
    }
    require(db.update("sources", ContentValues().apply { put("enabled", if (enabled) 1 else 0) }, "id=? AND removing=0", arrayOf(id)) == 1)
}

internal fun SourceStore.beginRemoval(id: String, confirmed: List<String>, extensionsOnly: Boolean = false) = writableDatabase.atomic {
    val plan = removalPlan(id)
    require(plan.isNotEmpty() && plan == confirmed) { "卸载范围已改变，请重新确认" }
    if (extensionsOnly) {
        require(plan.none { it in pendingRemoval() }) { "插件正在卸载" }
        require(plan.all { field(it,"role") == "extension" }) { "卸载需要重启，请重新确认" }
    }
    for (item in plan) writableDatabase.execSQL("UPDATE sources SET removing=1 WHERE id=?", arrayOf(item))
}

internal fun SourceStore.pendingRemoval() = ids("SELECT id FROM sources WHERE removing=1 ORDER BY id")

internal fun SourceStore.finishRemoval(confirmed: List<String>) = writableDatabase.atomic {
    require(pendingRemoval() == confirmed) { "待清理插件已改变" }
    writableDatabase.delete("sources", "removing=1", null)
}

// 页面扩展的持久资源均由 SQLite 外键管理，其他待卸载计划由启动恢复处理。
internal fun SourceStore.finishExtensionRemoval(confirmed: List<String>) = writableDatabase.atomic {
    for (id in confirmed) {
        require(writableDatabase.delete("sources", "id=? AND role='extension' AND removing=1", arrayOf(id)) == 1) {
            "待卸载的页面扩展已改变：$id"
        }
    }
}

/** owner 由宿主绑定。资源引用以外键保存，删除目标时保留其他条目的原有顺序。 */
internal class PluginData(private val store: SourceStore, private val owner: String) {
    fun cookies(host: String, contents: String? = null): String? {
        val request = JSONArray().put("cookies").put(if (contents == null) "get" else "set").put(host)
        if (contents != null) request.put(contents)
        return access(request, true) as? String
    }
    fun access(input: JSONArray): Any = access(input, false)
    private fun access(input: JSONArray, cookieAccess: Boolean): Any {
        store.requireActive(owner)
        val scope = input.getString(0)
        val op = input.getString(1)
        val name = input.getString(2)
        require(name.isNotEmpty() && name.length <= 256) { "存储键无效" }
        val permissions = JSONObject(store.field(owner, "manifest")).getJSONObject("permissions")
        val permission = if (cookieAccess && scope == "cookies") "session" else scope
        require(permission in setOf("storage", "session", "references") && permissions.opt(permission) == true) { "未授权插件存储：$scope" }
        val db = store.writableDatabase
        val refs = scope == "references"
        val table = if (refs) "plugin_refs" else "plugin_data"
        val where = if (refs) "owner=? AND name=?" else "owner=? AND name=? AND scope=?"
        val args = if (refs) arrayOf(owner,name) else arrayOf(owner,name,scope)
        if (op == "get") {
            if (refs) return JSONArray().apply {
                db.query(table,arrayOf("target","resource"),where,args,null,null,"ordinal").use {
                    while (it.moveToNext()) put(JSONObject().put("plugin",it.getString(0)).put("id",it.getString(1)))
                }
            }
            return db.query(table,arrayOf("value"),where,args,null,null,null).use { if (it.moveToFirst()) it.getString(0) else JSONObject.NULL }
        }
        require(op == "set" || op == "delete") { "未知存储操作" }
        db.atomic {
            db.delete(table,where,args)
            if (op == "set") {
                if (refs) {
                    val entries = input.getJSONArray(3)
                    require(entries.length() <= 4096) { "资源引用过多" }
                    db.compileStatement("INSERT INTO plugin_refs(owner,name,ordinal,target,resource) VALUES(?,?,?,?,?)").useStatement {
                        bindString(1,owner)
                        bindString(2,name)
                        for (i in 0 until entries.length()) {
                            val entry = entries.getJSONObject(i)
                            val id = entry.getString("id")
                            require(id.isNotEmpty() && id.length <= 1024) { "资源标识无效" }
                            bindLong(3,i.toLong())
                            bindString(4,entry.getString("plugin"))
                            bindString(5,id)
                            executeInsert()
                        }
                    }
                } else {
                    val value = input.get(3) as String
                    require(value.toByteArray().size <= 65536) { "插件存储值过大" }
                    db.execSQL("INSERT INTO plugin_data(owner,scope,name,value) VALUES(?,?,?,?)", arrayOf(owner,scope,name,value))
                }
                val limit = if (refs) 16384L else 1024L*1024
                val amount = if (refs) "COUNT(*)" else "SUM(length(CAST(value AS BLOB)) + length(name) + 1)"
                db.rawQuery("SELECT $amount FROM $table WHERE owner=?", arrayOf(owner)).use {
                    it.moveToFirst()
                    require(it.getLong(0) <= limit) { "此插件存储空间已满" }
                }
            }
        }
        return JSONObject.NULL
    }
}

private inline fun SQLiteStatement.useStatement(action: SQLiteStatement.() -> Unit) {
    try { action() } finally { close() }
}

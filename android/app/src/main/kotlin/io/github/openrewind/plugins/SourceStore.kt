// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
package io.github.openrewind.plugins

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import android.util.Base64
import okhttp3.HttpUrl
import org.json.JSONArray
import org.json.JSONObject
import java.security.KeyFactory
import java.security.MessageDigest
import java.security.Signature
import java.security.interfaces.RSAPublicKey
import java.security.spec.X509EncodedKeySpec

private val pluginId = Regex("[a-z][a-z0-9-]*(\\.[a-z][a-z0-9-]*)+")
private val contributionId = Regex("[a-z][a-z0-9-]{0,63}")

private fun JSONObject.validateIds(key: String) {
    if (!has(key)) return
    val ids = getJSONArray(key)
    val seen = mutableSetOf<String>()
    require(ids.length() <= 16) { "$key 声明过多" }
    for (i in 0 until ids.length()) {
        val id = ids.get(i)
        require(id is String && id.matches(contributionId) && seen.add(id)) { "$key 标识无效或重复" }
    }
}

internal fun JSONObject.slotVersion(): Int {
    if (!has("version")) return 1
    val value = get("version")
    require(value is Int && value in 1..65535) { "插槽版本无效" }
    return value
}

internal fun JSONObject.extensionSlots(): Map<String, Int> {
    if (!has("slots")) return emptyMap()
    val slots = getJSONArray("slots")
    require(slots.length() <= 16) { "插槽声明过多" }
    return buildMap {
        for (i in 0 until slots.length()) {
            val slot = slots.get(i)
            val (id, version) = when (slot) {
                is String -> slot to 1
                is JSONObject -> {
                    require(slot.keys().asSequence().toSet() == setOf("id", "version")) { "无效的插槽字段" }
                    (slot.get("id") as String) to slot.slotVersion()
                }
                else -> error("无效的插槽声明")
            }
            require(id.matches(contributionId) && put(id, version) == null) { "插槽标识无效或重复" }
        }
    }
}

internal fun JSONObject.objectList(key: String): List<JSONObject> {
    if (!has(key)) return emptyList()
    val values = getJSONArray(key)
    return (0 until values.length()).map(values::getJSONObject)
}

internal fun JSONObject.providesSlot(target: JSONObject): Boolean =
    optString("role") == "extension" && getString("id") == target.getString("pluginId") &&
        objectList("pages").any { page ->
            page.getString("id") == target.getString("pageId") &&
                page.extensionSlots()[target.getString("slotId")] == target.slotVersion()
        }

private fun JSONObject.validateSlotAddress() {
    require(keys().asSequence().all { it in setOf("pluginId", "pageId", "slotId", "version") }
        && getString("pluginId").let { it.length <= 128 && it.matches(pluginId) }
        && getString("pageId").matches(contributionId)
        && getString("slotId").matches(contributionId)) { "无效的插槽地址" }
    slotVersion()
}

internal data class SourceCandidate(val manifest: JSONObject, val code: String, val signer: String,
    val origin: String = "", val commit: String = "", val blob: String = "", val source: String = "") {
    val id = manifest.getString("id")
    val role = manifest.optString("role","source")
    val hasSlotActions = (manifest.optJSONArray("contributes")?.length() ?: 0) > 0
    val hasActions = manifest.optJSONArray("pages")?.let { pages ->
        (0 until pages.length()).any { (pages.getJSONObject(it).optJSONArray("actions")?.length() ?: 0) > 0 }
    } ?: false
    val hasAccount = manifest.optJSONArray("pages")?.let { pages ->
        (0 until pages.length()).any { pages.getJSONObject(it).optString("view") == "account" }
    } ?: false
    init {
        require(code.toByteArray().size <= 1024 * 1024) { "编译结果超过 1 MiB" }
        require(manifest.keys().asSequence().all { it in setOf("id","role","component","name","apiVersion","version","permissions","updateRepository","requires","migrationSignerSha256","pages","contributes","requiresSlots") }) { "不支持的声明字段" }
        val component = when (role) {
            "source","queue","extension" -> ""
            "engine" -> if (origin.startsWith("android-engine:") && signer.isNotEmpty()) "native-media3" else "media3"
            "player" -> "player-controls"
            "playlist" -> "local-playlists"
            else -> error("未知插件角色")
        }
        require(manifest.optString("component") == component) { "插件组件与角色不匹配" }
        val extension = role == "extension"
        require(manifest.get("apiVersion") == if (extension) 2 else 1) { "插件接口版本不兼容" }
        if (extension) {
            require(signer.isNotEmpty() && !manifest.has("requires") && !manifest.has("migrationSignerSha256")) { "页面扩展需要独立签名包" }
            require(manifest.getJSONArray("pages").length() in 1..16) { "页面扩展须声明 1 至 16 个页面" }
            val required = manifest.objectList("requiresSlots")
            require(required.size <= 16) { "必需插槽过多" }
            val targets = mutableSetOf<List<Any>>()
            for (target in required) {
                target.validateSlotAddress()
                val address = listOf(target.getString("pluginId"),target.getString("pageId"),target.getString("slotId"),target.slotVersion())
                require(targets.add(address)) { "必需插槽重复" }
            }
            if (manifest.has("contributes")) {
                val contributions = manifest.getJSONArray("contributes")
                val actions = mutableSetOf<String>()
                require(contributions.length() <= 16) { "插槽贡献过多" }
                for (i in 0 until contributions.length()) {
                    val item = contributions.getJSONObject(i)
                    require(item.keys().asSequence().toSet() == setOf("target", "id", "title")) { "无效的插槽贡献字段" }
                    val id = item.get("id")
                    val title = item.get("title")
                    require(id is String && id.matches(contributionId) && actions.add(id)) { "插槽动作标识无效或重复" }
                    require(title is String && title.isNotBlank() && title.length <= 64) { "无效的动作标题" }
                    item.getJSONObject("target").validateSlotAddress()
                }
            }
        } else {
            require(!manifest.has("contributes") && !manifest.has("requiresSlots")) { "插件接口不支持插槽声明" }
        }
        if (manifest.has("pages")) {
            val pages = manifest.getJSONArray("pages")
            val ids = mutableSetOf<String>()
            require(pages.length() <= 16)
            for (i in 0 until pages.length()) {
                val page = pages.getJSONObject(i)
                require(page.getString("id").matches(contributionId) && ids.add(page.getString("id"))) { "无效的页面标识" }
                val title = page.get("title")
                require(title is String && title.isNotBlank() && title.length <= 64) { "无效的页面标题" }
                if (extension) {
                    require(page.keys().asSequence().all { it in setOf("id", "title", "actions", "slots", "entry") }) { "未知页面字段" }
                    require(!page.has("entry") || page.get("entry") is Boolean) { "页面入口须为布尔值" }
                    page.validateIds("actions")
                    page.extensionSlots()
                } else {
                    require(page.getString("view") in setOf("search","library","account")) { "不支持的页面类型" }
                }
            }
        }
        if (manifest.has("migrationSignerSha256")) require(manifest.getString("migrationSignerSha256").matches(Regex("[0-9a-f]{64}"))) { "迁移公钥指纹无效" }
        if (manifest.has("requires")) require(manifest.getJSONArray("requires").length() <= 64) { "插件依赖过多" }
        if (manifest.has("updateRepository")) require(manifest.getString("updateRepository").matches(Regex("https://github\\.com/[A-Za-z0-9_-]+/[A-Za-z0-9_.-]+"))) { "无效的更新仓库" }
        require(id.matches(pluginId) && id.length <= 128) { "无效的音源标识" }
        require(manifest.get("name") is String && manifest.getString("name").isNotBlank() && manifest.getString("name").length <= 100)
        require(manifest.getString("version").matches(Regex("[0-9]+\\.[0-9]+\\.[0-9]+"))) { "无效的音源版本" }
        val permissions = manifest.getJSONObject("permissions")
        require(!hasAccount || permissions.opt("session") == true) { "账号页面需要会话授权" }
        if (extension) {
            require(permissions.keys().asSequence().all { it in setOf("storage", "requestHosts", "mediaHosts") }
                && permissions.getJSONArray("mediaHosts").length() == 0) { "页面扩展申请了不支持的权限" }
        } else if (role != "source") {
            require(!manifest.has("pages") && permissions.getJSONArray("mediaHosts").length() == 0 && !permissions.has("requestHosts")
                && !permissions.has("localAudio") && !permissions.has("session")) { "此角色仅可处理资源引用及私有数据" }
        }
        require(permissions.has("mediaHosts")) { "缺少媒体域名声明" }
        for (permission in permissions.keys()) {
            if (permission in setOf("storage","session","references","localAudio")) {
                require(permissions.get(permission) is Boolean) { "无效的存储权限" }
                continue
            }
            require(permission in setOf("mediaHosts", "requestHosts")) { "不支持的音源权限" }
            val hosts = permissions.getJSONArray(permission)
            for (i in 0 until hosts.length()) {
                val host = hosts.get(i) as String
                val domain = host.removePrefix("*.")
                val url = HttpUrl.Builder().scheme("https").host(domain).build()
                require('*' !in domain && url.host == domain && (host == domain || (permission == "mediaHosts" && url.topPrivateDomain() != null))) { "无效的域名" }
            }
        }
    }

    fun summary() = JSONObject().put("manifest", manifest).put("signer", signer).put("origin",origin).put("commit",commit).put("blob",blob)

    companion object {
        fun signed(text: String): SourceCandidate {
            val envelope = JSONObject(text)
            require(envelope.get("format") == 1) { "未知插件包格式" }
            fun bytes(key: String) = Base64.decode(envelope.getString(key), Base64.DEFAULT)
            val publicKey = KeyFactory.getInstance("RSA").generatePublic(X509EncodedKeySpec(bytes("publicKey"))) as RSAPublicKey
            require(publicKey.modulus.bitLength() >= 2048) { "签名公钥过短" }
            val payload = bytes("payload")
            val verifier = Signature.getInstance("SHA256withRSA")
            verifier.initVerify(publicKey)
            verifier.update(payload)
            require(verifier.verify(bytes("signature"))) { "插件包签名无效" }
            val record = JSONObject(payload.decodeToString())
            val fingerprint = MessageDigest.getInstance("SHA-256").digest(publicKey.encoded).joinToString("") { "%02x".format(it) }
            return SourceCandidate(record.getJSONObject("manifest"), record.getString("code"), fingerprint)
        }
    }
}

internal class SourceStore(context: Context, database: String? = "sources.db") : SQLiteOpenHelper(context, database, null, 5) {
    override fun onConfigure(db: SQLiteDatabase) { db.setForeignKeyConstraintsEnabled(true) }
    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL("CREATE TABLE sources (id TEXT PRIMARY KEY, manifest TEXT NOT NULL, code TEXT NOT NULL, signer TEXT NOT NULL)")
        addOrigins(db)
        db.createPluginData()
        defaultLedger(db)
        createRoles(db)
    }
    private fun addOrigins(db: SQLiteDatabase) {
        for (field in listOf("origin","revision","blob","source")) {
            db.execSQL("ALTER TABLE sources ADD COLUMN $field TEXT NOT NULL DEFAULT ''")
        }
    }
    override fun onUpgrade(db: SQLiteDatabase, from: Int, to: Int) {
        if (from < 2) addOrigins(db)
        if (from < 3) db.createPluginData()
        if (from < 4) defaultLedger(db)
        if (from < 5) createRoles(db)
    }
    private fun defaultLedger(db: SQLiteDatabase) = db.execSQL("CREATE TABLE applied_defaults(id TEXT PRIMARY KEY)")
    private fun createRoles(db: SQLiteDatabase) {
        db.execSQL("ALTER TABLE sources ADD COLUMN role TEXT NOT NULL DEFAULT 'source'")
        db.execSQL("CREATE TABLE active_roles(role TEXT PRIMARY KEY, plugin TEXT NOT NULL REFERENCES sources(id) ON DELETE CASCADE)")
    }
    fun active(role: String): String? = readableDatabase.rawQuery("SELECT a.plugin FROM active_roles a JOIN sources s ON a.plugin=s.id WHERE a.role=? AND s.enabled=1 AND s.removing=0",arrayOf(role)).use {
        if (it.moveToFirst()) it.getString(0) else null
    }
    fun selectRole(id: String) = writableDatabase.atomic {
        requireActive(id)
        val role = field(id,"role")
        require(role != "source" && role != "extension") { "此插件无需全局选择" }
        writableDatabase.execSQL("INSERT OR REPLACE INTO active_roles(role,plugin) VALUES(?,?)", arrayOf(role,id))
    }

    fun applyDefault(id: String, candidate: () -> SourceCandidate) = writableDatabase.atomic {
        val db = writableDatabase
        val applied = db.rawQuery("SELECT 1 FROM applied_defaults WHERE id=?",arrayOf(id)).use { it.moveToFirst() }
        if (!applied) {
            val installed = db.rawQuery("SELECT 1 FROM sources WHERE id=?",arrayOf(id)).use { it.moveToFirst() }
            if (!installed) install(candidate())
            db.execSQL("INSERT INTO applied_defaults(id) VALUES(?)",arrayOf(id))
        }
    }

    fun list() = JSONArray().apply {
        readableDatabase.rawQuery("SELECT s.manifest,s.signer,s.origin,s.revision,s.blob,s.enabled,a.plugin FROM sources s LEFT JOIN active_roles a ON a.plugin=s.id WHERE s.removing=0 ORDER BY s.id", null).use { cursor ->
            while (cursor.moveToNext()) put(JSONObject().put("manifest", JSONObject(cursor.getString(0))).put("signer", cursor.getString(1))
                .put("origin",cursor.getString(2)).put("commit",cursor.getString(3)).put("blob",cursor.getString(4)).put("enabled",cursor.getInt(5) == 1).put("active",!cursor.isNull(6) && cursor.getInt(5) == 1))
        }
    }

    fun field(id: String, column: String): String {
        require(column in setOf("code", "manifest", "source", "origin","role","signer"))
        return readableDatabase.query("sources", arrayOf(column), "id = ?", arrayOf(id), null,null,null).use {
            require(it.moveToFirst()) { "音源未安装：$id" }
            it.getString(0)
        }
    }

    fun hosts(id: String, permission: String): Set<String> {
        requireActive(id)
        val values = JSONObject(field(id, "manifest")).getJSONObject("permissions").optJSONArray(permission) ?: return emptySet()
        return (0 until values.length()).mapTo(mutableSetOf()) { values.getString(it) }
    }

    fun addedPermissions(candidate: SourceCandidate, previous: JSONObject?) = JSONObject().apply {
        if (previous == null) return@apply
        val before = previous.getJSONObject("permissions")
        val after = candidate.manifest.getJSONObject("permissions")
        for (key in listOf("storage","session","references","localAudio")) {
            if (before.opt(key) != true && after.opt(key) == true) put(key,true)
        }
        fun strings(values: JSONArray?) =
            if (values == null) emptyList() else (0 until values.length()).map(values::getString)
        for (key in listOf("mediaHosts","requestHosts")) {
            val approved = strings(before.optJSONArray(key))
            val added = strings(after.optJSONArray(key)).filter { host ->
                approved.none { allowed ->
                    allowed == host || (allowed.startsWith("*.") && host.removePrefix("*.").endsWith(allowed.drop(1)))
                }
            }
            if (added.isNotEmpty()) put(key,JSONArray(added))
        }
        if (candidate.origin.startsWith("android-engine:")) {
            val added = strings(JSONArray(candidate.code)) - strings(JSONArray(field(candidate.id,"code"))).toSet()
            if (added.isNotEmpty()) put("systemPermissions",JSONArray(added))
        }
    }

    fun migrationOrigin(candidate: SourceCandidate): String? {
        if (candidate.signer.isEmpty()) return null
        return readableDatabase.rawQuery("SELECT origin FROM sources WHERE id=? AND signer='' AND source<>'' AND removing=0", arrayOf(candidate.id)).use {
            if (it.moveToFirst()) it.getString(0).takeIf { origin -> origin.startsWith("content:") || origin.startsWith("https://github.com/") } else null
        }
    }

    fun checkIdentity(candidate: SourceCandidate, migrate: Boolean = false): JSONObject? {
        dependencies(candidate)
        checkRequiredSlots(candidate)
        return readableDatabase.rawQuery("SELECT signer, origin, manifest, removing FROM sources WHERE id = ?", arrayOf(candidate.id)).use {
            if (!it.moveToFirst()) return@use null
            require(it.getInt(3) == 0) { "插件正在卸载" }
            val old = JSONObject(it.getString(2))
            require(old.optString("role","source") == candidate.role) { "更新包不可更换角色" }
            if (migrate) {
                require(migrationOrigin(candidate) != null && old.optString("migrationSignerSha256") == candidate.signer) { "原音源未授权此签名" }
                val required = old.optJSONArray("requires") ?: JSONArray()
                require(dependencies(candidate).containsAll((0 until required.length()).map(required::getString))) { "迁移包缺少原有必需依赖" }
            } else {
                val previousApk = candidate.origin == "apk:${candidate.id}" && it.getString(1) == candidate.origin && it.getString(0).isEmpty()
                require(it.getString(0) == candidate.signer || previousApk) { "此身份已由其他安装来源使用" }
            }
            if (candidate.signer.isEmpty() && candidate.origin != it.getString(1)) {
                // 早期本地记录缺少 URI，首次绑定需重选完全相同的代码和声明。
                require(it.getString(1).isEmpty() && candidate.origin.startsWith("content:") && field(candidate.id,"code") == candidate.code && old.toString() == candidate.manifest.toString()) { "单文件安装来源不匹配" }
            }
            if (candidate.signer.isNotEmpty()) {
                val before = old.getString("version").split('.').map(String::toBigInteger)
                val after = candidate.manifest.getString("version").split('.').map(String::toBigInteger)
                val different = before.indices.firstOrNull { i -> before[i] != after[i] }
                require(different == null || after[different] > before[different]) { "签名包版本低于已安装版本" }
                if (different == null && !migrate) require(field(candidate.id,"code") == candidate.code && old.toString() == candidate.manifest.toString()) { "相同版本的签名包内容已改变" }
            }
            old
        }
    }

    fun install(candidate: SourceCandidate, migrate: Boolean = false) {
        val db = writableDatabase
        db.beginTransaction()
        try {
            val previous = checkIdentity(candidate,migrate)
            if (migrate) {
                require(previous != null) { "原安装记录不存在" }
                db.delete("plugin_data","owner=? AND scope IN ('session','cookies')",arrayOf(candidate.id))
            }
            val values = ContentValues().apply {
                put("id", candidate.id); put("manifest", candidate.manifest.toString())
                put("role",candidate.role)
                put("code", candidate.code); put("signer", candidate.signer)
                put("origin",candidate.origin); put("revision",candidate.commit); put("blob",candidate.blob); put("source",candidate.source)
            }
            if (db.update("sources",values,"id=?",arrayOf(candidate.id)) == 0) db.insertOrThrow("sources",null,values)
            if (previous == null && candidate.role !in setOf("source", "extension") && active(candidate.role) == null) selectRole(candidate.id)
            db.delete("plugin_deps","owner=?", arrayOf(candidate.id))
            for (target in dependencies(candidate))
                db.execSQL("INSERT INTO plugin_deps(owner,target) VALUES(?,?)", arrayOf(candidate.id,target))
            db.setTransactionSuccessful()
        } finally { db.endTransaction() }
    }
}

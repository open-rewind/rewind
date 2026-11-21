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

internal data class SourceCandidate(val manifest: JSONObject, val code: String, val signer: String) {
    val id = manifest.getString("id")
    init {
        require(code.toByteArray().size <= 1024 * 1024) { "编译结果超过 1 MiB" }
        require(manifest.keys().asSequence().toSet() == setOf("id","name","apiVersion","version","permissions")) { "不支持的声明字段" }
        require(manifest.get("apiVersion") == 1) { "音源接口版本不兼容" }
        require(id.matches(Regex("[a-z][a-z0-9-]*(\\.[a-z][a-z0-9-]*)+")) && id.length <= 128) { "无效的音源标识" }
        require(manifest.get("name") is String && manifest.getString("name").isNotBlank() && manifest.getString("name").length <= 100)
        require(manifest.getString("version").matches(Regex("[0-9]+\\.[0-9]+\\.[0-9]+"))) { "无效的音源版本" }
        val permissions = manifest.getJSONObject("permissions")
        require(permissions.has("mediaHosts")) { "缺少媒体域名声明" }
        for (permission in permissions.keys()) {
            require(permission in setOf("mediaHosts", "requestHosts")) { "不支持的音源权限" }
            val hosts = permissions.getJSONArray(permission)
            for (i in 0 until hosts.length()) {
                val host = hosts.get(i) as String
                require(host.isNotEmpty() && HttpUrl.Builder().scheme("https").host(host).build().host == host) { "无效的域名" }
            }
        }
    }

    fun summary() = JSONObject().put("manifest", manifest).put("signer", signer)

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

internal class SourceStore(context: Context, database: String? = "sources.db") : SQLiteOpenHelper(context, database, null, 1) {
    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL("CREATE TABLE sources (id TEXT PRIMARY KEY, manifest TEXT NOT NULL, code TEXT NOT NULL, signer TEXT NOT NULL)")
    }
    override fun onUpgrade(db: SQLiteDatabase, from: Int, to: Int) = error("未知音源数据库版本 $from → $to")

    fun list() = JSONArray().apply {
        readableDatabase.rawQuery("SELECT manifest, signer FROM sources ORDER BY id", null).use { cursor ->
            while (cursor.moveToNext()) put(JSONObject().put("manifest", JSONObject(cursor.getString(0))).put("signer", cursor.getString(1)))
        }
    }

    fun field(id: String, column: String): String {
        require(column in setOf("code", "manifest"))
        return readableDatabase.query("sources", arrayOf(column), "id = ?", arrayOf(id), null,null,null).use {
            require(it.moveToFirst()) { "音源未安装：$id" }
            it.getString(0)
        }
    }

    fun hosts(id: String, permission: String): Set<String> {
        val values = JSONObject(field(id, "manifest")).getJSONObject("permissions").optJSONArray(permission) ?: return emptySet()
        return (0 until values.length()).mapTo(mutableSetOf()) { values.getString(it) }
    }

    fun checkIdentity(candidate: SourceCandidate) {
        readableDatabase.rawQuery("SELECT signer FROM sources WHERE id = ?", arrayOf(candidate.id)).use {
            require(!it.moveToFirst() || it.getString(0) == candidate.signer) { "此身份已由其他安装来源使用" }
        }
    }

    fun install(candidate: SourceCandidate) {
        val db = writableDatabase
        db.beginTransaction()
        try {
            checkIdentity(candidate)
            db.replaceOrThrow("sources", null, ContentValues().apply {
                put("id", candidate.id); put("manifest", candidate.manifest.toString())
                put("code", candidate.code); put("signer", candidate.signer)
            })
            db.setTransactionSuccessful()
        } finally { db.endTransaction() }
    }
}

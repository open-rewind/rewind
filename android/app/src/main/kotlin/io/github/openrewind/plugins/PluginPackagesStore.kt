// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
package io.github.openrewind.plugins

import android.util.AtomicFile
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.security.KeyFactory
import java.security.MessageDigest
import java.security.Signature
import java.security.interfaces.RSAPublicKey
import java.security.spec.X509EncodedKeySpec

internal const val MAX_PLUGIN_PACKAGE_BYTES = 16 * 1024 * 1024
private val completePluginId = Regex("[a-z][a-z0-9-]*(\\.[a-z][a-z0-9-]*)+")

internal fun validatePluginManifest(manifest: JSONObject): JSONObject {
    require(manifest.keys().asSequence().toSet() == setOf("id", "name", "version", "apiVersion")) {
        "插件声明须包含 id、name、version 和 apiVersion"
    }
    val id = manifest.get("id")
    val name = manifest.get("name")
    val version = manifest.get("version")
    require(id is String && id.length <= 128 && id.matches(completePluginId)) { "插件标识无效" }
    require(name is String && name.isNotBlank() && name.length <= 100) { "插件名称无效" }
    require(version is String && version.matches(Regex("(0|[1-9][0-9]*)\\.(0|[1-9][0-9]*)\\.(0|[1-9][0-9]*)"))) {
        "插件版本须为三个非负整数"
    }
    require(manifest.get("apiVersion") == 1) { "插件接口版本不兼容" }
    return manifest
}

internal data class PluginPackage(val manifest: JSONObject, val code: String, val signer: String) {
    val id: String get() = manifest.getString("id")

    companion object {
        fun signed(text: String): PluginPackage {
            require(text.toByteArray().size <= MAX_PLUGIN_PACKAGE_BYTES) { "插件包超过 16 MiB" }
            val envelope = JSONObject(text)
            require(envelope.keys().asSequence().toSet() == setOf("format", "publicKey", "payload", "signature") &&
                envelope.get("format") == 1) { "未知插件包格式" }
            fun bytes(field: String): ByteArray {
                val value = envelope.get(field)
                require(value is String) { "插件包字段无效：$field" }
                return Base64.decode(value, Base64.DEFAULT)
            }
            val publicKey = KeyFactory.getInstance("RSA")
                .generatePublic(X509EncodedKeySpec(bytes("publicKey"))) as RSAPublicKey
            require(publicKey.modulus.bitLength() >= 2048) { "签名公钥过短" }
            val payload = bytes("payload")
            val verifier = Signature.getInstance("SHA256withRSA")
            verifier.initVerify(publicKey)
            verifier.update(payload)
            require(verifier.verify(bytes("signature"))) { "插件包签名无效" }
            val record = JSONObject(payload.decodeToString(throwOnInvalidSequence = true))
            require(record.keys().asSequence().toSet() == setOf("manifest", "code")) { "插件包内容无效" }
            val manifest = validatePluginManifest(record.getJSONObject("manifest"))
            val code = record.get("code")
            require(code is String && code.isNotBlank() && code.toByteArray().size <= 8 * 1024 * 1024) {
                "插件代码为空或超过 8 MiB"
            }
            val signer = MessageDigest.getInstance("SHA-256").digest(publicKey.encoded)
                .joinToString("") { "%02x".format(it) }
            return PluginPackage(manifest, code, signer)
        }
    }
}

/** 所有操作由模块的单线程执行器串行执行，每个插件记录独立原子替换。 */
internal class PluginPackagesStore(
    private val directory: File,
    private val bundled: () -> List<PluginPackage>,
) {
    init { check(directory.isDirectory || directory.mkdirs()) { "无法创建插件目录" } }

    private fun file(id: String): AtomicFile {
        require(id.length <= 128 && id.matches(completePluginId)) { "插件标识无效" }
        return AtomicFile(File(directory, "$id.json"))
    }

    private fun exists(id: String): Boolean =
        File(directory, "$id.json").exists() || File(directory, "$id.json.bak").exists()

    private fun read(id: String): JSONObject = file(id).openRead().use {
        JSONObject(it.readBytes().decodeToString(throwOnInvalidSequence = true)).also { record ->
            require(validatePluginManifest(record.getJSONObject("manifest")).getString("id") == id) {
                "插件记录标识不匹配"
            }
            require(record.get("code") is String && record.get("signer") is String && record.get("enabled") is Boolean) {
                "插件记录无效"
            }
            record.getJSONObject("config")
        }
    }

    private fun write(file: AtomicFile, contents: String) {
        val output = file.startWrite()
        try {
            output.write(contents.toByteArray())
            file.finishWrite(output)
        } catch (error: Exception) {
            file.failWrite(output)
            throw error
        }
    }

    private fun write(id: String, record: JSONObject) = write(file(id), record.toString())

    private fun initialize() {
        val marker = File(directory, "initialized")
        if (!marker.exists() && !File(directory, "initialized.bak").exists()) {
            installDefaults(false)
            write(AtomicFile(marker), "1")
        }
    }

    fun list(): JSONArray {
        initialize()
        val files = requireNotNull(directory.listFiles()) { "无法读取插件目录" }
        val ids = files.mapNotNull {
            when {
                it.name.endsWith(".json.bak") -> it.name.removeSuffix(".json.bak")
                it.name.endsWith(".json") -> it.name.removeSuffix(".json")
                else -> null
            }
        }.distinct().sorted()
        return JSONArray().apply {
            for (id in ids) put(read(id).apply { remove("signer") })
        }
    }

    fun refreshBundled(revisions: JSONObject, load: (String) -> PluginPackage) {
        initialize()
        val marker = AtomicFile(File(directory, "bundled-revisions"))
        val previous = try {
            marker.openRead().bufferedReader().use { JSONObject(it.readText()) }
        } catch (_: java.io.FileNotFoundException) {
            JSONObject()
        }
        if (revisions.toString() == previous.toString()) return
        for (id in revisions.keys()) {
            if (revisions.getString(id) == previous.optString(id) || !exists(id)) continue
            val candidate = load(id)
            val installed = read(id)
            if (candidate.signer == installed.getString("signer") &&
                (candidate.code != installed.getString("code") ||
                    candidate.manifest.toString() != installed.getJSONObject("manifest").toString())) {
                install(candidate)
            }
        }
        write(marker, revisions.toString())
    }

    fun install(candidate: PluginPackage): JSONObject {
        val previous = if (exists(candidate.id)) read(candidate.id) else null
        require(previous == null || previous.getString("signer") == candidate.signer) { "更新包签名与已安装插件不一致" }
        val record = JSONObject().put("manifest", candidate.manifest).put("code", candidate.code)
            .put("signer", candidate.signer).put("enabled", previous?.getBoolean("enabled") ?: true)
            .put("config", previous?.getJSONObject("config") ?: JSONObject())
        write(candidate.id, record)
        return candidate.manifest
    }

    fun setEnabled(id: String, enabled: Boolean) = write(id, read(id).put("enabled", enabled))

    fun setConfig(id: String, json: String) {
        require(json.toByteArray().size <= 1024 * 1024) { "插件配置超过 1 MiB" }
        val config = JSONObject(json)
        write(id, read(id).put("config", config))
    }

    fun uninstall(id: String) {
        // 安装标记先落盘，防止卸载后下次启动把默认插件重新装回。
        initialize()
        file(id).delete()
        check(!exists(id)) { "无法删除插件记录" }
    }

    private fun installDefaults(enableExisting: Boolean) {
        val defaults = bundled()
        for (candidate in defaults) {
            if (!exists(candidate.id)) {
                install(candidate)
            } else {
                val previous = read(candidate.id)
                require(previous.getString("signer") == candidate.signer) { "默认插件签名与已安装插件不一致" }
                if (enableExisting) write(candidate.id, previous.put("enabled", true))
            }
        }
    }

    fun restoreDefaults() {
        installDefaults(true)
        write(AtomicFile(File(directory, "initialized")), "1")
    }
}

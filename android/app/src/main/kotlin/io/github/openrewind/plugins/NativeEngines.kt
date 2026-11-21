// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
package io.github.openrewind.plugins

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import java.security.MessageDigest
import org.json.JSONArray
import org.json.JSONObject

internal class NativeEngines(private val context: Context) {
    private val pm = context.packageManager
    private val action = "io.github.openrewind.ENGINE"
    private fun services(id: String? = null) =
        pm.queryIntentServices(Intent(action).setPackage(id), PackageManager.GET_META_DATA)
            .map { it.serviceInfo }.filter { it.exported && it.enabled && it.applicationInfo.enabled }

    fun catalog() = JSONArray().apply {
        for (info in services()) put(JSONObject().put("id",info.packageName).put("name",info.loadLabel(pm)))
    }

    @Suppress("DEPRECATION")
    fun inspect(id: String): SourceCandidate {
        val service = services(id).singleOrNull() ?: error("找不到唯一的原生引擎服务")
        require(service.metaData?.getInt("io.github.openrewind.engine.apiVersion") == 1) { "引擎接口版本不兼容" }
        val info = pm.getPackageInfo(id, PackageManager.GET_PERMISSIONS or PackageManager.GET_SIGNATURES)
        require(info.sharedUserId == null && service.applicationInfo.targetSdkVersion >= 24) { "引擎必须使用独立应用身份" }
        val allowed = setOf("android.permission.FOREGROUND_SERVICE","android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK",
            "android.permission.WAKE_LOCK", "$id.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION")
        val requested = info.requestedPermissions.orEmpty().toSortedSet()
        val extra = requested - allowed
        require(extra.isEmpty()) { "引擎申请了额外的系统权限：" + extra.joinToString() }
        val cert = requireNotNull(info.signatures?.singleOrNull()) { "引擎必须由一个证书签名" }
        val signer = MessageDigest.getInstance("SHA-256").digest(cert.toByteArray()).joinToString("") { "%02x".format(it) }
        val manifest = JSONObject().put("id", id).put("name", service.loadLabel(pm).toString())
            .put("role","engine").put("component","native-media3").put("version",info.versionName)
            .put("apiVersion",1).put("permissions",JSONObject().put("mediaHosts",JSONArray()))
        val origin = ComponentName(id,service.name).flattenToString()
        return SourceCandidate(manifest, JSONArray(requested).toString(), signer, "android-engine:$origin")
    }

    fun approved(store: SourceStore, id: String): ComponentName {
        val candidate = inspect(id)
        require(store.active("engine") == id && store.field(id,"signer") == candidate.signer &&
            store.field(id,"origin") == candidate.origin && store.field(id,"code") == candidate.code &&
            store.field(id,"manifest") == candidate.manifest.toString()) { "请重新确认 Android 引擎和系统权限" }
        return requireNotNull(ComponentName.unflattenFromString(candidate.origin.removePrefix("android-engine:")))
    }

    fun reconcile(store: SourceStore) {
        val installed = store.list()
        for (i in 0 until installed.length()) {
            val row = installed.getJSONObject(i)
            if (!row.getString("origin").startsWith("android-engine:")) continue
            val id = row.getJSONObject("manifest").getString("id")
            try {
                pm.getApplicationInfo(id, 0)
            } catch (_: PackageManager.NameNotFoundException) {
                store.beginRemoval(id, store.removalPlan(id))
            }
        }
    }
}

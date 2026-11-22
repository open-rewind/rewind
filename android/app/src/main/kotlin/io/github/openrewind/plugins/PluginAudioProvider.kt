// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
package io.github.openrewind.plugins

import android.content.ContentProvider
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.database.Cursor
import android.net.Uri
import android.os.ParcelFileDescriptor
import java.io.File
import java.io.FileNotFoundException
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

/** 每次会话获得独立 URI，撤销旧会话不会影响新会话对同一媒体的读取。 */
class PluginAudioProvider : ContentProvider() {
    companion object {
        private val resources = ConcurrentHashMap<String, Uri>()

        internal fun grant(context: Context, packageName: String, source: Uri): Uri {
            val token = UUID.randomUUID().toString()
            val uri = Uri.Builder().scheme("content").authority("${context.packageName}.plugin-audio").appendPath(token).build()
            resources[token] = source
            try { context.grantUriPermission(packageName, uri, Intent.FLAG_GRANT_READ_URI_PERMISSION) }
            catch (error: Exception) { resources.remove(token); throw error }
            return uri
        }

        internal fun revoke(context: Context, uri: Uri) {
            resources.remove(uri.lastPathSegment)
            context.revokeUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
    }

    override fun onCreate() = true
    private fun source(uri: Uri): Uri = resources[uri.lastPathSegment]
        ?: throw FileNotFoundException("播放会话读权已撤销")

    override fun openFile(uri: Uri, mode: String): ParcelFileDescriptor {
        require(mode == "r") { "播放资源只支持读取" }
        val original = source(uri)
        return if (original.scheme == "file") ParcelFileDescriptor.open(File(requireNotNull(original.path)), ParcelFileDescriptor.MODE_READ_ONLY)
        else requireNotNull(requireNotNull(context).contentResolver.openFileDescriptor(original, "r")) { "无法打开播放资源" }
    }

    override fun getType(uri: Uri): String? = requireNotNull(context).contentResolver.getType(source(uri))
    override fun query(uri: Uri, projection: Array<out String>?, selection: String?, selectionArgs: Array<out String>?, sortOrder: String?): Cursor? =
        requireNotNull(context).contentResolver.query(source(uri), projection, selection, selectionArgs, sortOrder)
    override fun insert(uri: Uri, values: ContentValues?): Uri = throw UnsupportedOperationException("播放资源只支持读取")
    override fun update(uri: Uri, values: ContentValues?, selection: String?, selectionArgs: Array<out String>?): Int = throw UnsupportedOperationException("播放资源只支持读取")
    override fun delete(uri: Uri, selection: String?, selectionArgs: Array<out String>?): Int = throw UnsupportedOperationException("播放资源只支持读取")
}

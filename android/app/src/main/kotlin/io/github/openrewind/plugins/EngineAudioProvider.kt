// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
package io.github.openrewind.plugins

import android.content.ContentProvider
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.ContentUris
import android.content.res.AssetFileDescriptor
import android.database.Cursor
import android.net.Uri
import android.os.Binder
import android.os.Bundle
import android.os.ParcelFileDescriptor
import android.provider.MediaStore
import android.system.Os
import android.system.OsConstants
import androidx.media3.datasource.DataSpec
import androidx.media3.datasource.DefaultDataSource
import java.io.FileNotFoundException
import java.io.File
import java.util.UUID
import java.util.concurrent.ArrayBlockingQueue
import java.util.concurrent.ThreadPoolExecutor
import java.util.concurrent.TimeUnit

/** 外部引擎拿到可撤回的音频流。文件路径、远程 URL 和资源来源保留在宿主进程。 */
@androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)
class EngineAudioProvider : ContentProvider() {
    private val store by lazy { SourceStore(requireNotNull(context)) }
    override fun onCreate() = true

    companion object {
        private data class Grant(val token: Uri, val source: Uri, val engine: String)
        private var grant: Grant? = null
        private var output: ParcelFileDescriptor? = null
        private val transfers = ThreadPoolExecutor(1, 2, 30, TimeUnit.SECONDS, ArrayBlockingQueue<Runnable>(2))

        @Synchronized internal fun allow(context: Context, engine: String, source: Uri): Uri {
            revoke(context)
            val audio = when (source.scheme) {
                "rewind-media", "https", "http" -> source
                "file" -> {
                    val path = File(requireNotNull(source.path)).canonicalPath
                    val collection = MediaStore.Audio.Media.EXTERNAL_CONTENT_URI
                    val id = context.contentResolver.query(collection, arrayOf("_id"), "_data=?",
                        arrayOf(path), null)?.use { if (it.moveToFirst()) it.getLong(0) else null }
                    ContentUris.withAppendedId(collection,requireNotNull(id) { "文件不在系统音频库中" })
                }
                "content" -> {
                    require(source.authority == "media" && source.pathSegments.size == 4 &&
                        source.pathSegments[1] == "audio" && source.pathSegments[2] == "media" &&
                        source.lastPathSegment?.toLongOrNull() != null) { "无效的系统音频资源" }
                    source
                }
                else -> error("原生引擎不支持该音频来源")
            }
            val token = Uri.Builder().scheme("content").authority(context.packageName + ".engine-audio")
                .appendPath(UUID.randomUUID().toString()).build()
            context.grantUriPermission(engine,token,Intent.FLAG_GRANT_READ_URI_PERMISSION)
            grant = Grant(token, audio, engine)
            return token
        }
        @Synchronized internal fun revoke(context: Context) {
            val old = grant ?: return
            grant = null
            stopTransfer()
            context.revokeUriPermission(old.token, Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        private fun stopTransfer() {
            output?.let {
                try { Os.shutdown(it.fileDescriptor, OsConstants.SHUT_RDWR) }
                catch (_: android.system.ErrnoException) { /* 对端可能已关闭。 */ }
            }
            output = null
        }
    }
    override fun openTypedAssetFile(uri: Uri, mimeTypeFilter: String, opts: Bundle?): AssetFileDescriptor {
        val offset = opts?.getLong("offset",0) ?: 0
        require(offset >= 0)
        val app = requireNotNull(context)
        val current = synchronized(Companion) {
            grant?.takeIf { it.token == uri } ?: throw SecurityException("当前音频读取权已失效")
        }
        val caller = Binder.getCallingUid()
        check(app.packageManager.getPackagesForUid(caller)?.singleOrNull() == current.engine) { "音频仅限当前引擎读取" }
        val identity = Binder.clearCallingIdentity()
        try {
            NativeEngines(app).approved(store,current.engine)
            val source = PluginMedia(store, DefaultDataSource.Factory(app).createDataSource(), app)
            try {
                val length = source.open(DataSpec.Builder().setUri(current.source).setPosition(offset).build())
                synchronized(Companion) {
                    check(grant === current) { "当前曲目已切换" }
                    stopTransfer()
                    val (reader, writer) = ParcelFileDescriptor.createReliableSocketPair()
                    output = writer
                    try {
                        transfers.execute {
                            try {
                                val buffer = ByteArray(32768)
                                val stream = ParcelFileDescriptor.AutoCloseOutputStream(writer)
                                while (synchronized(Companion) { output === writer }) {
                                    val count = source.read(buffer,0,buffer.size)
                                    if (count == -1) break
                                    stream.write(buffer,0,count)
                                }
                            } catch (error: Exception) {
                                writer.closeWithError(error.message ?: "读取音频失败")
                            } finally {
                                synchronized(Companion) { if (output === writer) output = null }
                                writer.close()
                                source.close()
                            }
                        }
                    } catch (error: Exception) {
                        output = null
                        reader.close()
                        writer.close()
                        throw error
                    }
                    return AssetFileDescriptor(reader,0,length)
                }
            } catch (error: Exception) {
                source.close()
                throw FileNotFoundException(error.message).apply { initCause(error) }
            }
        } finally { Binder.restoreCallingIdentity(identity) }
    }
    override fun openFile(uri: Uri, mode: String): ParcelFileDescriptor {
        if (mode != "r") throw SecurityException("音频只读")
        return openTypedAssetFile(uri,"audio/*",null).parcelFileDescriptor
    }
    override fun getType(uri: Uri) = "application/octet-stream"
    override fun query(uri: Uri, projection: Array<out String>?, selection: String?, args: Array<out String>?, order: String?): Cursor? = null
    override fun insert(uri: Uri, values: ContentValues?): Uri = throw UnsupportedOperationException()
    override fun update(uri: Uri, values: ContentValues?, selection: String?, args: Array<out String>?): Int = throw UnsupportedOperationException()
    override fun delete(uri: Uri, selection: String?, args: Array<out String>?): Int = throw UnsupportedOperationException()
}

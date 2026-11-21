// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
package io.github.openrewind.midiengine

import android.content.ContentResolver
import android.net.Uri
import android.os.Bundle
import android.os.ParcelFileDescriptor
import androidx.media3.datasource.BaseDataSource
import androidx.media3.datasource.DataSpec
import java.io.FileNotFoundException

@androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)
internal class CurrentAudio(private val resolver: ContentResolver) : BaseDataSource(false) {
    private var input: ParcelFileDescriptor.AutoCloseInputStream? = null
    private var location: Uri? = null
    override fun open(dataSpec: DataSpec): Long {
        transferInitializing(dataSpec)
        val options = Bundle().apply { putLong("offset", dataSpec.position) }
        val file = resolver.openTypedAssetFileDescriptor(dataSpec.uri, "*/*", options)
            ?: throw FileNotFoundException("宿主未提供当前音频")
        input = ParcelFileDescriptor.AutoCloseInputStream(file.parcelFileDescriptor)
        location = dataSpec.uri
        transferStarted(dataSpec)
        return file.declaredLength
    }
    override fun getUri() = location
    override fun read(buffer: ByteArray, offset: Int, length: Int): Int {
        val count = requireNotNull(input).read(buffer, offset, length)
        if (count > 0) bytesTransferred(count)
        return count
    }
    override fun close() {
        val stream = input ?: return
        input = null
        location = null
        try { stream.close() } finally { transferEnded() }
    }
}

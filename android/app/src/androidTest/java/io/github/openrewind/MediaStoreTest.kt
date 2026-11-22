// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
package io.github.openrewind

import android.content.ContentUris
import android.content.ContentValues
import android.os.Build
import android.provider.MediaStore
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Assume.assumeTrue
import org.junit.Test
import java.io.FileNotFoundException
import java.util.UUID

class MediaStoreTest {
    @Test fun readsOneRecordAndRejectsMissingOrMalformedId() {
        assumeTrue(Build.VERSION.SDK_INT >= 29)
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        val resolver = context.contentResolver
        val values = ContentValues().apply {
            put(MediaStore.MediaColumns.DISPLAY_NAME, "rewind-test-${UUID.randomUUID()}.mid")
            put(MediaStore.MediaColumns.MIME_TYPE, "audio/midi")
            put(MediaStore.MediaColumns.RELATIVE_PATH, "Music/OpenRewindTest")
        }
        val uri = requireNotNull(resolver.insert(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, values))
        try {
            val id = ContentUris.parseId(uri).toString()
            val audio = readAudio(context, id)
            assertEquals(ContentUris.parseId(uri), ContentUris.parseId(audio.uri))
            assertEquals("audio/midi", audio.mimeType)
            assertThrows(FileNotFoundException::class.java) { readAudio(context, Long.MAX_VALUE.toString()) }
            assertThrows(IllegalArgumentException::class.java) { readAudio(context, "../1") }
        } finally {
            resolver.delete(uri, null, null)
        }
    }
}

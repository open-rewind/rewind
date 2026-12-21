// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
package io.github.openrewind

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class LocalLyricsTest {
    @get:Rule val folder = TemporaryFolder()

    @Test fun readsOnlyMatchingSidecarsAndBoundsTheirSize() {
        val track = folder.newFile("test.song.mid")
        folder.newFile("test.lrc").writeText("unrelated")
        assertNull(localLyrics(track))
        val file = folder.newFile("test.song.lrc")
        file.writeText("\uFEFF[00:01]line")
        assertEquals(LocalLyrics("[00:01]line", embedded = false), localLyrics(track))
        file.writeBytes(ByteArray(1024 * 1024 + 1))
        assertThrows(IllegalArgumentException::class.java) { localLyrics(track) }
    }
}

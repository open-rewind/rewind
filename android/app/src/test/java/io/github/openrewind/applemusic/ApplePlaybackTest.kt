// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
package io.github.openrewind.applemusic

import androidx.media3.common.MediaMetadata
import androidx.media3.common.Player
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ApplePlaybackTest {
    @Test fun acceptsPlayableMusicAndRejectsNonSongResults() {
        assertTrue(isAppleSong("6798551300", true, MediaMetadata.MEDIA_TYPE_MUSIC, "歌曲", "专辑"))
        assertFalse(isAppleSong("123", true, MediaMetadata.MEDIA_TYPE_MUSIC, "歌手", null))
        assertFalse(isAppleSong("123", false, MediaMetadata.MEDIA_TYPE_MUSIC, "歌曲", "专辑"))
        assertFalse(isAppleSong("123", true, MediaMetadata.MEDIA_TYPE_ALBUM, "专辑", "专辑"))
        assertFalse(isAppleSong("i.example", true, MediaMetadata.MEDIA_TYPE_MUSIC, "歌曲", "专辑"))
    }

    @Test fun resolvesArtworkDimensions() {
        assertEquals("https://example.org/600x600bb.jpg", appleArtwork("https://example.org/{w}x{h}bb.jpg"))
    }

    @Test fun recognizesAutoAdvanceAndLatePlaylistReplacement() {
        assertTrue(isAppleContinuation(Player.DISCONTINUITY_REASON_AUTO_TRANSITION, 0, null))
        assertTrue(isAppleContinuation(Player.DISCONTINUITY_REASON_REMOVE, 282000, 285239))
    }

    @Test fun doesNotTakeOverManualChangesOrUnknownDurations() {
        assertFalse(isAppleContinuation(Player.DISCONTINUITY_REASON_SEEK, 282000, 285239))
        assertFalse(isAppleContinuation(Player.DISCONTINUITY_REASON_REMOVE, 12000, 285239))
        assertFalse(isAppleContinuation(Player.DISCONTINUITY_REASON_REMOVE, 282000, null))
        assertFalse(isAppleContinuation(Player.DISCONTINUITY_REASON_REMOVE, 0, 0))
    }
}

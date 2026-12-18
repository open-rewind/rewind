// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
package io.github.openrewind.applemusic

import androidx.media3.common.Player
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ApplePlaybackTest {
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

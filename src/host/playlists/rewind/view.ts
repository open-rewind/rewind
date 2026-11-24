// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import {
  registerRewindScreen,
  registerRewindViews,
} from '../../shared/rewind-ui/navigation/contributions';
import CustomPlaylist from './CustomPlaylist';

export function registerPlaylistViews(ctx: Context) {
  registerRewindViews(ctx, () => [
    registerRewindScreen(ctx, 'CustomPlaylist', {title: '本地歌单'}, CustomPlaylist),
  ]);
}

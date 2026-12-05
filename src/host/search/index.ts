// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import {
  registerRewindScreen,
  registerRewindViews,
} from '../shared/rewind-ui/navigation/contributions';
import SearchPage from './SearchPage';
import TrackLinkPage from './TrackLinkPage';

export const name = 'org.openrewind.search';
export const inject = ['ui', 'rewindUi', 'sources'];

export function apply(ctx: Context) {
  registerRewindViews(ctx, () => [
    ctx.ui.declareSlot('music.search.results'),
    ctx.ui.declareSlot('music.search.suggestions'),
    registerRewindScreen(ctx, 'SearchPage', {title: '搜索'}, SearchPage),
    registerRewindScreen(ctx, 'TrackLink', {title: '歌曲链接'}, TrackLinkPage),
  ]);
}

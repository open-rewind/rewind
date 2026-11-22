// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import {
  registerRewindScreen,
  registerRewindViews,
} from '../shared/rewind-ui/navigation/contributions';
import SearchPage from './SearchPage';

export const manifest = {
  id: 'org.openrewind.search',
  name: '聚合搜索',
  version: '1.0.0',
  apiVersion: 3,
} as const;
export const inject = ['ui', 'rewindUi', 'sources'];

export function apply(ctx: Context) {
  registerRewindViews(ctx, () => [
    ctx.ui.declareSlot('music.search.results'),
    ctx.ui.declareSlot('music.search.suggestions'),
    registerRewindScreen(ctx, 'SearchPage', {title: '搜索'}, SearchPage),
  ]);
}

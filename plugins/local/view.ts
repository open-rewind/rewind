// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import {
  registerRewindScreen,
  registerRewindViews,
} from '../../src/host/shared/rewind-ui/navigation/contributions';
import LocalMusic from './LocalMusic';

export function registerLocalViews(ctx: Context) {
  registerRewindViews(ctx, () => [
    registerRewindScreen(
      ctx,
      'LocalMusic',
      {title: '本地音乐', location: 'source', order: 0},
      LocalMusic,
    ),
  ]);
}

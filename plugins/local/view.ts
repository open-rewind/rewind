// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import locales from '../../src/host/shared/rewind-ui/locales';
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
      {title: locales.LOCAL_MUSIC, location: 'source', order: 0},
      LocalMusic,
    ),
  ]);
}

// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import {
  registerRewindScreen,
  registerRewindViews,
} from '../../src/host/shared/rewind-ui/navigation/contributions';
import LocalMusic from './LocalMusic';
import {registerShortcut} from '../../src/host/shared/catalog-ui/shortcuts';
import tabIcons from '../../src/host/shared/rewind-ui/theme/tabIcons';
import locales from '../../src/host/shared/rewind-ui/locales';

export function registerLocalViews(ctx: Context) {
  registerRewindViews(ctx, () => [
    registerRewindScreen(ctx, 'LocalMusic', {title: '本地音乐'}, LocalMusic),
    registerShortcut(
      ctx,
      {id: 'localMusic', title: locales.LOCAL_MUSIC, icon: tabIcons.LOCAL, order: 0},
      () => ctx.ui.navigate('LocalMusic'),
    ),
  ]);
}

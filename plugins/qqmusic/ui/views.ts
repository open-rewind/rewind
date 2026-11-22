// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import {registerRewindScreen, registerRewindViews} from '../../rewind/src/navigation/contributions';
import locales from '../../rewind/src/locales';
import {registerCatalogViews} from '../../shared/catalog-ui/views';
import QQMusicLogin from './QQMusicLogin';
import image from './qqmusic.png';

export function registerQQViews(ctx: Context) {
  registerRewindViews(ctx, () => [
    ...registerCatalogViews(ctx, 'qqMusic'),
    registerRewindScreen(
      ctx,
      'QQMusicLogin',
      {title: locales.QQ_MUSIC, location: 'account', order: 20, image},
      QQMusicLogin,
    ),
  ]);
}

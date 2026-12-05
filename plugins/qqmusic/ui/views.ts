// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import {
  registerRewindScreen,
  registerRewindViews,
} from '../../../src/host/shared/rewind-ui/navigation/contributions';
import locales from '../../../src/host/shared/rewind-ui/locales';
import {registerCatalogViews} from '../../../src/host/shared/catalog-ui/views';
import {openCatalogAccount} from '../../../src/host/shared/catalog-ui/accounts';
import {qqHome} from './home';
import QQMusicLogin from './QQMusicLogin';
import image from './qqmusic.png';
import QQUserProfile from './QQUserProfile';

export async function registerQQViews(ctx: Context) {
  const account = await openCatalogAccount(ctx, {
    key: 'qqMusic',
    page: 'QQMusicLogin',
    home: qqHome(ctx),
  });
  ctx.catalogAccounts.register(account);
  registerRewindViews(ctx, () => [
    ...registerCatalogViews(ctx, 'qqMusic'),
    registerRewindScreen(ctx, 'QQUserInfo', {title: '用户资料'}, QQUserProfile),
    registerRewindScreen(
      ctx,
      'QQMusicLogin',
      {title: locales.QQ_MUSIC, location: 'account', order: 20, image},
      QQMusicLogin,
    ),
  ]);
}

// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import {
  registerRewindScreen,
  registerRewindViews,
} from '../../shared/rewind-ui/navigation/contributions';
import locales from '../../shared/rewind-ui/locales';
import {registerCatalogViews} from '../../shared/catalog-ui/views';
import {openCatalogAccount} from '../../shared/catalog-ui/accounts';
import {qqHome} from './home';
import QQMusicLogin from './QQMusicLogin';
import image from './qqmusic.png';

export async function registerQQViews(ctx: Context) {
  const account = await openCatalogAccount(ctx, {
    key: 'qqMusic',
    page: 'QQMusicLogin',
    home: qqHome(ctx),
    normalize: ({uin, headpic, nick}) => ({userId: uin, avatarUrl: headpic, nickname: nick}),
  });
  ctx.catalogAccounts.register(account);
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

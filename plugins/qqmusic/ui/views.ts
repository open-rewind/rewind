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
    ...registerCatalogViews(ctx, 'qqMusic', {
      async load(query, signal) {
        const catalog = ctx.sources.get(ctx.pluginId)?.catalog;
        if (catalog?.kind !== 'qqmusic') throw new Error('QQ 音乐音源未启用');
        const response = await catalog.api.withSignal(signal).search_suggest(query);
        if (response?.code !== 0) throw new Error('搜索建议失败（' + response?.code + '）');
        const data = response.data;
        if (!data) throw new Error('搜索建议响应缺少结果');
        return {
          songs: data.song?.itemlist ?? [],
          albums: data.album?.itemlist ?? [],
          artists: data.singer?.itemlist ?? [],
        };
      },
    }),
    registerRewindScreen(
      ctx,
      'QQMusicLogin',
      {title: locales.QQ_MUSIC, location: 'account', order: 20, image},
      QQMusicLogin,
    ),
  ]);
}

// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import {officialCatalog} from '../../../src/host/shared/catalog-ui/services/officialCatalog';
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

export async function registerQQViews(ctx: Context) {
  const account = await openCatalogAccount(ctx, {
    key: 'qqMusic',
    page: 'QQMusicLogin',
    home: qqHome(ctx),
  });
  ctx.catalogAccounts.register(account);
  registerRewindViews(ctx, () => [
    ...registerCatalogViews(ctx, 'qqMusic', {
      async load(query, signal) {
        const catalog = officialCatalog(ctx.sources.get(ctx.pluginId));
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
      {title: locales.QQ_MUSIC, location: 'source', order: 20, image},
      QQMusicLogin,
    ),
  ]);
}

// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import type {DiscoveryCard} from '@openrewind/music/discovery';
import {officialCatalog} from '../../../src/host/shared/catalog-ui/services/officialCatalog';
import {neteaseArtwork} from '../../../src/host/shared/catalog-ui/services/netease/artwork';
import locales from '../../../src/host/shared/rewind-ui/locales';

export function registerDiscovery(ctx: Context) {
  const source = officialCatalog(ctx.sources.get(ctx.pluginId));
  if (source?.kind !== 'netease') throw new Error('网易云目录不可用');
  const sourceId = ctx.pluginId;
  for (const [screen, title, shortcutIcon, order] of [
    ['Cloud', locales.CLOUD_DRIVE, 'cloud-outline', 10],
    ['Msg', locales.INBOX, 'email-outline', 20],
    ['Radio', locales.RADIOS, 'radio-tower', 30],
  ] as const) {
    ctx.discovery.register({
      id: `${sourceId}/shortcut/${screen}`,
      sourceId,
      title,
      placement: 'source',
      order,
      shortcutIcon,
      requiresAccount: true,
      open: () => ctx.rewindUi.navigate(screen),
    });
  }
  ctx.inject(['personalRadio'], (scope) => {
    scope.discovery.register({
      id: sourceId + '/personal-fm',
      sourceId,
      placement: 'source',
      title: locales.PRIVATE_FM,
      shortcutIcon: 'radio',
      order: 40,
      requiresAccount: true,
      open: () => scope.personalRadio.toggle(),
    });
  });
  for (const [key, title, page, placement, order] of [
    ['recommended', locales.RECOMMEND, 'MusicRecommend', 'home', 10],
    ['popular', locales.HOT_PLAYLISTS, 'HotPlaylist', 'source', 20],
    ['charts', locales.CHARTS, 'Charts', 'source', 30],
    ['radio', locales.RADIOS, 'Radio', 'source', 40],
  ] as const) {
    ctx.discovery.register({
      id: sourceId + '/' + key,
      sourceId,
      title,
      placement,
      order,
      requiresAccount: key === 'recommended',
      featured: key === 'recommended',
      open: () => ctx.rewindUi.navigate(page),
      async load(signal): Promise<DiscoveryCard[]> {
        const api = source.api.withSignal(signal);
        if (key === 'radio') {
          const response = await api.radio_hot(0, 8);
          if (response.code !== 200 || !response.djRadios)
            throw new Error(response.message || String(response.code));
          return response.djRadios.map((item) => ({
            id: String(item.id),
            title: item.name,
            artwork: neteaseArtwork(item.picUrl, 360),
            open: () => ctx.rewindUi.navigate('RadioDetail', {item}),
          }));
        }
        let playlists;
        if (key === 'recommended') {
          const response = await api.recommend_playlists();
          if (response.code !== 200 || !response.recommend)
            throw new Error(response.message || String(response.code));
          playlists = response.recommend;
        } else if (key === 'charts') {
          const response = await api.charts();
          if (response.code !== 200 || !response.list)
            throw new Error(response.message || String(response.code));
          playlists = response.list;
        } else {
          const response = await api.topPlaylist({limit: 8});
          if (response.code !== 200 || !response.playlists)
            throw new Error(response.message || String(response.code));
          playlists = response.playlists;
        }
        return playlists.slice(0, 8).flatMap((playlist) =>
          playlist.id == null || !playlist.name
            ? []
            : [
                {
                  id: String(playlist.id),
                  title: playlist.name,
                  artwork: neteaseArtwork(
                    playlist.coverImgUrl ||
                      (typeof playlist.picUrl === 'string' ? playlist.picUrl : undefined),
                    360,
                  ),
                  open: () =>
                    ctx.rewindUi.navigate('Playlist', {
                      api: 'netEase',
                      playlist,
                      isTopList: key === 'charts',
                    }),
                },
              ],
        );
      },
    });
  }
  ctx.discovery.register({
    id: sourceId + '/followed',
    sourceId,
    placement: 'source',
    order: 50,
    title: locales.SUB_NEW_SONGS,
    requiresAccount: true,
    open: () => ctx.rewindUi.navigate('SubNewSongs'),
  });
}

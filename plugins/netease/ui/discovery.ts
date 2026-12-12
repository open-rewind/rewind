// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import type {DiscoveryCard} from '@openrewind/music/discovery';
import {officialCatalog} from '../../../src/host/shared/catalog-ui/services/officialCatalog';
import {playlistRoute} from '../../../src/host/shared/catalog-ui/services/entityRoutes';
import {neteaseArtwork} from '../../../src/host/shared/catalog-ui/services/netease/artwork';
import locales from '../../../src/host/shared/rewind-ui/locales';

export function registerDiscovery(ctx: Context) {
  const source = officialCatalog(ctx.sources.get(ctx.pluginId));
  if (source?.kind !== 'netease') throw new Error('网易云目录不可用');
  const sourceId = ctx.pluginId;
  for (const [screen, title, icon, order, open] of [
    ['Cloud', locales.CLOUD_DRIVE, 'cloud-outline', 10, () => ctx.rewindUi.navigate('Cloud')],
    [
      'ListenRecord',
      '听歌排行',
      'history',
      20,
      () => {
        const profile = ctx.catalogAccounts.get(sourceId)?.snapshot().loginProfile;
        if (profile?.userId != null) ctx.ui.navigate('ListenRecord', {profile});
      },
    ],
    [
      'PlaylistIntersection',
      '歌单交集',
      'vector-intersection',
      30,
      () => ctx.rewindUi.navigate('PlaylistIntersection'),
    ],
  ] as const) {
    ctx.discovery.register({
      id: `${sourceId}/shortcut/${screen}`,
      sourceId,
      title,
      order,
      icon,
      requiresAccount: true,
      open,
    });
  }
  ctx.inject(['personalRadio'], (scope) => {
    scope.discovery.register({
      id: sourceId + '/personal-fm',
      sourceId,
      title: locales.PRIVATE_FM,
      icon: 'radio',
      order: 40,
      requiresAccount: true,
      open: () => scope.personalRadio.toggle(),
    });
  });
  for (const [slot, title, page, order] of [
    ['personalized', locales.RECOMMEND, 'MusicRecommend', 10],
    ['popular', locales.HOT_PLAYLISTS, 'HotPlaylist', 20],
    ['charts', locales.CHARTS, 'Charts', 30],
    ['stations', locales.RADIOS, 'Radio', 40],
  ] as const) {
    ctx.discovery.register({
      id: sourceId + '/' + slot,
      sourceId,
      title,
      slot,
      order,
      requiresAccount: slot === 'personalized',
      open: () => ctx.rewindUi.navigate(page),
      async load(signal): Promise<DiscoveryCard[]> {
        const api = source.api.withSignal(signal);
        if (slot === 'stations') {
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
        if (slot === 'personalized') {
          const response = await api.recommend_playlists();
          if (response.code !== 200 || !response.recommend)
            throw new Error(response.message || String(response.code));
          playlists = response.recommend;
        } else if (slot === 'charts') {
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
        return playlists.slice(0, 8).flatMap((playlist) => {
          const route = playlistRoute({api: 'netEase', playlist, isTopList: slot === 'charts'});
          if (!route) return [];
          const artwork = neteaseArtwork(
            route.artwork || (typeof playlist.picUrl === 'string' ? playlist.picUrl : undefined),
            360,
          );
          return [
            {
              id: route.id,
              playlistId: route.id,
              title: route.title,
              artwork,
              open: () => ctx.rewindUi.navigate('PlaylistPage', {...route, artwork}),
            },
          ];
        });
      },
    });
  }
  ctx.discovery.register({
    id: sourceId + '/followed',
    sourceId,
    slot: 'new_releases',
    order: 50,
    title: locales.SUB_NEW_SONGS,
    requiresAccount: true,
    open: () => ctx.rewindUi.navigate('SubNewSongs'),
  });
  ctx.discovery.register({
    id: sourceId + '/categories',
    sourceId,
    slot: 'categories',
    title: '浏览分类',
    order: 0,
    open: () => ctx.rewindUi.navigate('HotPlaylist'),
    async load(signal) {
      signal.throwIfAborted();
      return source.api.playlist_category_names.slice(1, 25).map(({name}) => ({
        id: name,
        title: name,
        open: () => ctx.rewindUi.navigate('HotPlaylist', {category: name}),
      }));
    },
  });
}

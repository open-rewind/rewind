// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import {PlaybackSourceError} from '@openrewind/music';
import {sourceEntities} from '../../src/host/shared/catalog-ui/services/sourceEntities';
import {sharedSongId} from '../../src/host/shared/catalog-ui/services/sharedSongLink';
import {createRequestScope} from '../../src/host/shared/requests';
import {neteaseFavorites, neteasePlaylists, neteaseTrack} from './sourcePlaylists';
import {createNeteaseCatalog} from './catalog';
import {neteaseComments} from './sourceComments';
import {neteaseSavedCollections} from './savedCollections';
import {neteaseAlbumDetails} from './albumDetails';
import {neteaseUserDetails} from './userDetails';
import {neteaseArtistDetails} from './artistDetails';

export const manifest = {
  id: 'org.openrewind.netease',
  name: '网易云音乐',
  version: '1.0.0',
  apiVersion: 1,
} as const;
export const name = manifest.id;
export const inject = ['sources'];

export function apply(ctx: Context) {
  const scope = createRequestScope(ctx);
  const catalog = createNeteaseCatalog(scope);
  const sessionCatalog = (signal: AbortSignal) =>
    createNeteaseCatalog(scope.currentSession(), signal);
  ctx.sources.register({
    id: manifest.id,
    name: manifest.name,
    supportsQuality: true,
    comments: neteaseComments(sessionCatalog),
    savedCollections: neteaseSavedCollections(sessionCatalog),
    favorites: neteaseFavorites(manifest.id, sessionCatalog),
    playlists: neteasePlaylists(manifest.id, sessionCatalog),
    catalog: {kind: 'netease', api: catalog},
    albumDetails: neteaseAlbumDetails(manifest.id, catalog, sessionCatalog),
    artistDetails: neteaseArtistDetails(manifest.id, catalog, sessionCatalog),
    userDetails: neteaseUserDetails(catalog),
    entities: sourceEntities(manifest.id, {kind: 'netease', api: catalog}),
    trackActions: ['artist', 'album', 'comment', 'share', 'lyric', 'download'],
    async search(query, {signal, cursor}) {
      if (!query.trim()) return {tracks: []};
      const offset = cursor === undefined ? 0 : Number(cursor);
      if (!Number.isSafeInteger(offset) || offset < 0) throw new Error('网易云搜索游标无效');
      const data = await createNeteaseCatalog(scope, signal).cloud_search({
        keywords: query,
        offset,
        limit: 30,
      });
      if (data.code !== 200)
        throw new Error(
          '网易云音乐业务码 ' + data.code + (data.message ? ' · ' + data.message : ''),
        );
      if (data.result?.songCount === 0) return {tracks: []};
      if (!data.result?.songs) throw new Error('网易云音乐响应缺少歌曲列表');
      const tracks = data.result.songs.map((item) => neteaseTrack(manifest.id, item));
      const next = offset + tracks.length;
      return {
        tracks,
        cursor: tracks.length && next < (data.result.songCount ?? next) ? String(next) : undefined,
      };
    },
    async resolve(trackId, {signal, quality}) {
      if (!/^\d+$/.test(trackId)) throw new Error('网易云曲目标识无效');
      const result = await createNeteaseCatalog(scope, signal).musicUrl({
        id: trackId,
        br: quality === 'high' ? 320000 : 128000,
      });
      const item = result.data?.[0];
      if (item?.freeTrialInfo) throw new PlaybackSourceError('preview', '网易云歌曲仅提供试听');
      if (item?.code !== 200 || !item.url)
        throw new PlaybackSourceError(
          'authorization',
          '网易云未返回播放授权（' + item?.code + '）',
        );
      return {kind: 'media.uri', payload: {uri: item.url.replace(/^http:/, 'https:')}};
    },
    resolveLink: (url, {signal}) =>
      scope.run(async (request) => {
        const id = await sharedSongId('netEase', url, request);
        if (!id) return;
        const result = await createNeteaseCatalog(scope, request).song_detail([{id}]);
        const track = result?.songs.find((item) => String(item.id) === id);
        if (!track) throw new Error('网易云音乐未返回分享歌曲');
        return neteaseTrack(manifest.id, track);
      }, signal),
  });
  ctx.inject(['ui', 'rewindUi', 'storage', 'catalogAccounts'], async (owner) => {
    const {registerNeteaseViews} = await import('./ui/views');
    await registerNeteaseViews(owner);
  });
}

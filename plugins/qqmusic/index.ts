// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import {sourceEntities} from '../../src/host/shared/catalog-ui/services/sourceEntities';
import {sharedSongId} from '../../src/host/shared/catalog-ui/services/sharedSongLink';
import * as z from 'zod';
import {createRequestScope} from '../../src/host/shared/requests';
import {createQQSession} from './catalog/session';
import {createQQCatalog} from './catalog/api';
import {qqFavorites, qqPlaylists, qqTrack} from './sourcePlaylists';
import {qqComments} from './sourceComments';
import {qqSavedCollections} from './savedCollections';
import {qqAlbumDetails} from './albumDetails';
import {qqArtistDetails} from './artistDetails';

export const manifest = {
  id: 'org.openrewind.qqmusic',
  name: 'QQ 音乐',
  version: '1.0.0',
  apiVersion: 1,
} as const;
export const name = manifest.id;
export const inject = ['sources', 'storage'];
const cursorSchema = z.object({
  searchId: z.string(),
  page: z.number().int(),
  start: z.record(z.string(), z.unknown()),
});

export function apply(ctx: Context) {
  const scope = createRequestScope(ctx);
  const sessions = createQQSession(ctx, scope);
  const catalog = createQQCatalog(scope, sessions);
  const sessionCatalog = (signal: AbortSignal) =>
    createQQCatalog(scope.currentSession(), sessions, signal);
  ctx.sources.register({
    id: manifest.id,
    name: manifest.name,
    supportsQuality: true,
    comments: qqComments(sessionCatalog),
    savedCollections: qqSavedCollections(sessionCatalog),
    favorites: qqFavorites(manifest.id, sessionCatalog),
    playlists: qqPlaylists(manifest.id, sessionCatalog),
    catalog: {kind: 'qqmusic', api: catalog},
    albumDetails: qqAlbumDetails(manifest.id, catalog, sessionCatalog),
    artistDetails: qqArtistDetails(manifest.id, catalog, sessionCatalog),
    userDetails: {
      webUrl: (id) =>
        'https://i.y.qq.com/n2/m/share/profile_v2/index.html?encrypt_uin=' + encodeURIComponent(id),
    },
    entities: sourceEntities(manifest.id, {kind: 'qqmusic', api: catalog}),
    trackActions: ['artist', 'album', 'comment', 'share', 'lyric', 'download'],
    async search(query, {signal, cursor}) {
      if (!query.trim()) return {tracks: []};
      const previous = cursor ? cursorSchema.parse(JSON.parse(cursor)) : undefined;
      const result = await createQQCatalog(scope, sessions, signal).searchSongPage(query, previous);
      return {
        tracks: result.songs.map((item) => qqTrack(manifest.id, item)),
        cursor: result.cursor ? JSON.stringify(result.cursor) : undefined,
      };
    },
    async resolve(trackId, {signal, quality}) {
      if (!trackId) throw new Error('QQ 音乐曲目标识无效');
      const uri = await createQQCatalog(scope, sessions, signal).getMusicUrl(
        trackId,
        quality === 'high',
      );
      return {kind: 'media.uri', payload: {uri}};
    },
    resolveLink: (url, {signal}) =>
      scope.run(async (request) => {
        const id = await sharedSongId('qqMusic', url, request);
        if (!id) return;
        const track = await createQQCatalog(scope, sessions, request).trackDetail(id);
        return qqTrack(manifest.id, track);
      }, signal),
  });
  ctx.inject(['ui', 'rewindUi', 'catalogAccounts'], async (owner) => {
    const {registerQQViews} = await import('./ui/views');
    await registerQQViews(owner);
  });
}

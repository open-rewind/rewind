// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import * as z from 'zod';
import {createRequestScope} from '../../src/host/shared/requests';
import {createQQSession} from './catalog/session';
import {createQQCatalog} from './catalog/api';
import {qqPlaylists, qqTrack} from './sourcePlaylists';

export const manifest = {
  id: 'org.openrewind.qqmusic',
  name: 'QQ 音乐',
  version: '1.0.0',
  apiVersion: 1,
} as const;
export const name = manifest.id;
export const inject = ['sources', 'storage'];
export const Config = z.object({highQuality: z.boolean().default(false)});
export type Config = z.infer<typeof Config>;
const cursorSchema = z.object({
  searchId: z.string(),
  page: z.number().int(),
  start: z.record(z.string(), z.unknown()),
});

export function apply(ctx: Context, config: Config) {
  const scope = createRequestScope(ctx);
  const sessions = createQQSession(ctx, scope);
  const catalog = createQQCatalog(scope, sessions);
  ctx.sources.register({
    id: manifest.id,
    name: manifest.name,
    supportsQuality: true,
    playlists: qqPlaylists(manifest.id, (signal) =>
      createQQCatalog(scope.currentSession(), sessions, signal),
    ),
    catalog: {kind: 'qqmusic', api: catalog},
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
        quality ? quality === 'high' : config.highQuality,
      );
      return {kind: 'media.uri', payload: {uri}};
    },
  });
  ctx.inject(['ui', 'rewindUi', 'catalogAccounts'], async (owner) => {
    const {registerQQViews} = await import('./ui/views');
    await registerQQViews(owner);
  });
}

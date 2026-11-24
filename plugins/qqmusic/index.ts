// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import * as z from 'zod';
import {scopeSource} from '../../src/host/shared/source';
import {createRequestScope} from '../../src/host/shared/requests';
import {createQQSession} from './catalog/session';
import {createQQCatalog} from './catalog/api';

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
  ctx.sources.register(
    scopeSource(ctx, {
      id: manifest.id,
      name: manifest.name,
      catalog: {kind: 'qqmusic', api: catalog},
      trackActions: ['artist', 'album', 'comment', 'share', 'lyric', 'download'],
      async search(query, {signal, cursor}) {
        if (!query.trim()) return {tracks: []};
        const previous = cursor ? cursorSchema.parse(JSON.parse(cursor)) : undefined;
        const result = await createQQCatalog(scope, sessions, signal).searchSongPage(
          query,
          previous,
        );
        return {
          tracks: result.songs.map((item) => {
            const mid = item.mid ?? item.songmid;
            const title = item.name ?? item.songname;
            if (!mid || !title) throw new Error('QQ 音乐曲目缺少标识或标题');
            return {
              ref: {sourceId: manifest.id, trackId: mid},
              title,
              artists: (item.singer ?? []).map(({name: artist}) => artist),
              album: item.album?.name,
              durationMs: item.interval === undefined ? undefined : item.interval * 1000,
              artwork: item.album?.mid
                ? 'https://y.gtimg.cn/music/photo_new/T002R300x300M000' + item.album.mid + '.jpg'
                : undefined,
              catalogTrack: {...item, api: 'qqMusic' as const},
            };
          }),
          cursor: result.cursor ? JSON.stringify(result.cursor) : undefined,
        };
      },
      async resolve(trackId, {signal}) {
        if (!trackId) throw new Error('QQ 音乐曲目标识无效');
        const uri = await createQQCatalog(scope, sessions, signal).getMusicUrl(
          trackId,
          config.highQuality,
        );
        return {kind: 'media.uri', payload: {uri: uri.replace(/^http:/, 'https:')}};
      },
    }),
  );
  ctx.inject(['ui', 'rewindUi', 'catalogAccounts'], async (owner) => {
    const {registerQQViews} = await import('./ui/views');
    await registerQQViews(owner);
  });
}

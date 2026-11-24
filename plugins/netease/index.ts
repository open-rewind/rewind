// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import * as z from 'zod';
import {scopeSource} from '../../src/host/shared/source';
import {createRequestScope} from '../../src/host/shared/requests';
import {createNeteaseCatalog} from './catalog';

export const manifest = {
  id: 'org.openrewind.netease',
  name: '网易云音乐',
  version: '1.0.0',
  apiVersion: 1,
} as const;
export const name = manifest.id;
export const inject = ['sources'];
export const Config = z.object({highQuality: z.boolean().default(false)});
export type Config = z.infer<typeof Config>;

export function apply(ctx: Context, config: Config) {
  const scope = createRequestScope(ctx);
  const catalog = createNeteaseCatalog(scope);
  ctx.sources.register(
    scopeSource(ctx, {
      id: manifest.id,
      name: manifest.name,
      catalog: {kind: 'netease', api: catalog},
      trackActions: ['artist', 'album', 'comment', 'share', 'lyric', 'download'],
      async search(query, {signal, cursor}) {
        if (!query.trim()) return {tracks: []};
        const offset = cursor === undefined ? 0 : Number(cursor);
        if (!Number.isSafeInteger(offset) || offset < 0) throw new Error('网易云搜索游标无效');
        const data = await createNeteaseCatalog(scope, signal).search({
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
        const tracks = data.result.songs.map((item) => {
          if (item.id === undefined || !item.name) throw new Error('网易云曲目缺少标识或标题');
          const album =
            typeof item.album === 'object'
              ? item.album
              : !Array.isArray(item.al)
                ? item.al
                : undefined;
          return {
            ref: {sourceId: manifest.id, trackId: String(item.mainTrackId ?? item.id)},
            title: item.name,
            artists: (item.artists ?? item.ar ?? []).flatMap(({name: artist}) =>
              artist ? [artist] : [],
            ),
            album: album?.name ?? undefined,
            durationMs: item.duration ?? item.dt,
            artwork: album?.picUrl,
            catalogTrack: {...item, api: 'netEase' as const},
          };
        });
        const next = offset + tracks.length;
        return {
          tracks,
          cursor:
            tracks.length && next < (data.result.songCount ?? next) ? String(next) : undefined,
        };
      },
      async resolve(trackId, {signal}) {
        if (!/^\d+$/.test(trackId)) throw new Error('网易云曲目标识无效');
        const result = await createNeteaseCatalog(scope, signal).musicUrl({
          id: trackId,
          br: config.highQuality ? 320000 : 128000,
        });
        const item = result.data?.[0];
        if (item?.freeTrialInfo) throw new Error('网易云歌曲仅提供试听');
        if (item?.code !== 200 || !item.url)
          throw new Error('网易云未返回播放授权（' + item?.code + '）');
        return {kind: 'media.uri', payload: {uri: item.url.replace(/^http:/, 'https:')}};
      },
    }),
  );
  ctx.inject(['ui', 'rewindUi', 'storage', 'catalogAccounts'], async (owner) => {
    const {registerNeteaseViews} = await import('./ui/views');
    await registerNeteaseViews(owner);
  });
}

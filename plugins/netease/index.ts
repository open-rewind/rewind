// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import * as z from 'zod';
import {AccountPage} from './account';
import {scopeSource} from '../shared/source';

export const manifest = {
  id: 'org.openrewind.netease',
  name: '网易云音乐',
  version: '1.0.0',
  apiVersion: 3,
} as const;
export const name = manifest.id;
export const inject = ['sources'];
export const Config = z.object({highQuality: z.boolean().default(false)});
export type Config = z.infer<typeof Config>;

const envelope = z.object({code: z.number(), message: z.string().optional()});
export async function request(
  path: string,
  signal: AbortSignal,
  session = false,
): Promise<unknown> {
  const response = await fetch('https://music.163.com' + path, {
    // RN 与 DOM 的声明对 onabort 可空性不同，运行时共用标准实例。
    signal: signal as RequestInit['signal'],
    credentials: session ? 'include' : 'omit',
  });
  if (!response.ok) throw new Error('网易云音乐 HTTP ' + response.status);
  const data: unknown = await response.json();
  return data;
}
async function read<T extends z.ZodType>(
  path: string,
  schema: T,
  signal: AbortSignal,
  session = false,
): Promise<z.infer<T>> {
  const data = await request(path, signal, session);
  const status = envelope.parse(data);
  if (status.code !== 200)
    throw new Error(
      '网易云音乐业务码 ' + status.code + (status.message ? ' · ' + status.message : ''),
    );
  return schema.parse(data);
}
const song = z.object({
  id: z.number(),
  name: z.string(),
  artists: z.array(z.object({name: z.string()})),
  album: z.object({name: z.string(), picUrl: z.string().optional()}),
  duration: z.number().nonnegative(),
});
const results = z.object({
  result: z.object({songCount: z.number().int().nonnegative(), songs: z.array(song).optional()}),
});
const audio = z.object({
  data: z.array(
    z.object({
      id: z.number(),
      code: z.number(),
      url: z.string().nullable(),
      freeTrialInfo: z.unknown(),
    }),
  ),
});

export function apply(ctx: Context, config: Config) {
  ctx.sources.register(
    scopeSource(ctx, {
      id: manifest.id,
      name: manifest.name,
      async search(query, {signal, cursor}) {
        if (!query.trim()) return {tracks: []};
        const offset = cursor === undefined ? 0 : Number(cursor);
        if (!Number.isSafeInteger(offset) || offset < 0) throw new Error('网易云搜索游标无效');
        const {result} = await read(
          '/api/search/get/web?type=1&limit=30&offset=' +
            offset +
            '&s=' +
            encodeURIComponent(query),
          results,
          signal,
        );
        if (result.songCount === 0) return {tracks: []};
        if (!result.songs) throw new Error('网易云音乐响应缺少歌曲列表');
        const tracks = result.songs.map((item) => ({
          ref: {sourceId: manifest.id, trackId: String(item.id)},
          title: item.name,
          artists: item.artists.map(({name: artist}) => artist),
          album: item.album.name,
          durationMs: item.duration,
          artwork: item.album.picUrl,
        }));
        const next = offset + tracks.length;
        return {
          tracks,
          cursor: tracks.length && next < result.songCount ? String(next) : undefined,
        };
      },
      async resolve(trackId, {signal}) {
        if (!/^\d+$/.test(trackId)) throw new Error('网易云曲目标识无效');
        const {data} = await read(
          '/api/song/enhance/player/url?ids=' +
            encodeURIComponent('[' + trackId + ']') +
            '&br=' +
            (config.highQuality ? 320000 : 128000),
          audio,
          signal,
          true,
        );
        const item = data.find(({id}) => String(id) === trackId);
        if (item?.freeTrialInfo) throw new Error('网易云歌曲仅提供试听');
        if (item?.code !== 200 || !item.url)
          throw new Error('网易云未返回播放授权（' + item?.code + '）');
        return {kind: 'media.uri', payload: {uri: item.url.replace(/^http:/, 'https:')}};
      },
    }),
  );
  ctx.inject(['ui'], (ui) => {
    ui.ui.registerPage({id: 'netease-account', title: '网易云账号', component: AccountPage});
  });
}

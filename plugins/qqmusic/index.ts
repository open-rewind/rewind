// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import * as z from 'zod';
import {scopeSource} from '../shared/source';

export const manifest = {
  id: 'org.openrewind.qqmusic',
  name: 'QQ 音乐',
  version: '1.0.0',
  apiVersion: 3,
} as const;
export const name = manifest.id;
export const inject = ['sources', 'storage'];
export const Config = z.object({highQuality: z.boolean().default(false)});
export type Config = z.infer<typeof Config>;
const envelope = z.object({
  code: z.number(),
  req_0: z.object({code: z.number(), data: z.unknown()}).optional(),
});

async function call<T extends z.ZodType>(
  module: string,
  method: string,
  param: Record<string, unknown>,
  schema: T,
  signal: AbortSignal,
): Promise<z.infer<T>> {
  const data = {
    comm: {
      ct: 24,
      cv: 4747474,
      format: 'json',
      platform: 'yqq.json',
      uin: '0',
      g_tk: 5381,
      g_tk_new_20200303: 5381,
    },
    req_0: {module, method, param},
  };
  const response = await fetch(
    'https://u.y.qq.com/cgi-bin/musicu.fcg?data=' + encodeURIComponent(JSON.stringify(data)),
    {signal: signal as RequestInit['signal'], credentials: 'omit'},
  );
  if (!response.ok) throw new Error('QQ 音乐 HTTP ' + response.status);
  const raw: unknown = await response.json();
  const result = envelope.parse(raw);
  if (result.code !== 0 || result.req_0?.code !== 0 || !result.req_0.data)
    throw new Error('QQ 音乐业务码 ' + result.code + '/' + result.req_0?.code);
  return schema.parse(result.req_0.data);
}
const cursorSchema = z.object({
  sid: z.string(),
  nextpage: z.number().int(),
  nextpage_start: z.record(z.string(), z.unknown()),
});
const song = z.object({
  mid: z.string(),
  name: z.string(),
  singer: z.array(z.object({name: z.string()})),
  album: z.object({name: z.string()}),
  interval: z.number().nonnegative(),
});
const searchSchema = z.object({
  body: z.object({item_song: z.object({items: z.array(song).optional()}).optional()}),
  meta: cursorSchema.extend({ret: z.number(), is_filter: z.number().optional()}),
});
const detailSchema = z.object({
  track_info: z.object({type: z.number(), file: z.object({media_mid: z.string().min(1)})}),
});
const urlSchema = z.object({
  sip: z.array(z.string()).optional(),
  midurlinfo: z.array(z.object({result: z.number(), purl: z.string()})),
});

export function apply(ctx: Context, config: Config) {
  let guid: Promise<string> | undefined;
  function getGuid() {
    guid ??= ctx.storage.get<string | null>('guid', null).then(async (stored) => {
      if (stored) return stored;
      const value = String(Math.floor(Math.random() * 9_000_000_000) + 1_000_000_000);
      await ctx.storage.set('guid', value);
      return value;
    });
    return guid;
  }
  ctx.sources.register(
    scopeSource(ctx, {
      id: manifest.id,
      name: manifest.name,
      async search(query, {signal, cursor}) {
        if (!query.trim()) return {tracks: []};
        const previous = cursor ? cursorSchema.parse(JSON.parse(cursor)) : undefined;
        const {meta, body} = await call(
          'music.adaptor.SearchAdaptor',
          'do_search_v2',
          {
            searchid: previous?.sid ?? String(Date.now()),
            search_type: 100,
            page_num: 30,
            query,
            page_id: previous?.nextpage ?? 1,
            highlight: 0,
            grp: 1,
            ...(previous ? {page_start: previous.nextpage_start} : {}),
          },
          searchSchema,
          signal,
        );
        if (meta.ret !== 0 || (meta.is_filter ?? 0) < 0) throw new Error('QQ 音乐搜索被拒绝');
        const items = body.item_song?.items;
        if (!items && meta.nextpage !== -1) throw new Error('QQ 音乐响应缺少曲目');
        return {
          tracks: (items ?? []).map((item) => ({
            ref: {sourceId: manifest.id, trackId: item.mid},
            title: item.name,
            artists: item.singer.map(({name: artist}) => artist),
            album: item.album.name,
            durationMs: item.interval * 1000,
          })),
          cursor:
            meta.nextpage === -1 || meta.nextpage_start.song === -1
              ? undefined
              : JSON.stringify({
                  sid: meta.sid,
                  nextpage: meta.nextpage,
                  nextpage_start: meta.nextpage_start,
                }),
        };
      },
      async resolve(trackId, {signal}) {
        const guidValue = await getGuid();
        const {track_info} = await call(
          'music.pf_song_detail_svr',
          'get_song_detail_yqq',
          {song_mid: trackId},
          detailSchema,
          signal,
        );
        const data = await call(
          'music.vkey.GetVkey',
          'UrlGetVkey',
          {
            guid: guidValue,
            songmid: [trackId],
            songtype: [track_info.type],
            filename: [(config.highQuality ? 'M800' : 'M500') + track_info.file.media_mid + '.mp3'],
            uin: '0',
            ctx: 0,
          },
          urlSchema,
          signal,
        );
        const item = data.midurlinfo[0];
        if (!item?.purl || item.result !== 0)
          throw new Error('QQ 音乐未返回播放授权（' + item?.result + '）');
        if (/^https?:\/\//.test(item.purl))
          return {kind: 'media.uri', payload: {uri: item.purl.replace(/^http:/, 'https:')}};
        const hosts = data.sip?.length
          ? data.sip
          : (
              await call(
                'music.audioCdnDispatch.cdnDispatch',
                'GetCdnDispatch',
                {
                  guid: guidValue,
                  uid: '0',
                  use_new_domain: 1,
                  use_ipv6: 1,
                },
                z.object({sip: z.array(z.string())}),
                signal,
              )
            ).sip;
        const base = hosts.find((url) => /^https?:\/\//.test(url));
        if (!base) throw new Error('QQ 音乐未提供 CDN 地址');
        return {
          kind: 'media.uri',
          payload: {
            uri:
              base.replace(/^http:/, 'https:').replace(/\/$/, '') +
              '/' +
              item.purl.replace(/^\//, ''),
          },
        };
      },
    }),
  );
}

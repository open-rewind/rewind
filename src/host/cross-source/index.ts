// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import type {CrossSourceMatching} from '@openrewind/music';
import {emptyLyrics, readNeteaseLyrics, readQQLyrics} from '../shared/catalog-ui/lyricData';
import {createRequestScope} from '../shared/requests';
import {getSinger, getSong} from '../shared/catalog-ui/services/trackFields';
import {findMatchingTrack, matchingRecordings} from './trackMatch';
import {searchLrcLib} from './lrclib';
import {officialCatalog} from '../shared/catalog-ui/services/officialCatalog';

export const name = 'org.openrewind.cross-source';
export const inject = ['sources'];

export function apply(ctx: Context) {
  const scope = createRequestScope(ctx);
  const netease = (signal: AbortSignal) => {
    const catalog = officialCatalog(ctx.sources.get('org.openrewind.netease'));
    return catalog?.kind === 'netease' ? catalog.api.withSignal(signal) : undefined;
  };
  const qqmusic = (signal: AbortSignal) => {
    const catalog = officialCatalog(ctx.sources.get('org.openrewind.qqmusic'));
    return catalog?.kind === 'qqmusic' ? catalog.api.withSignal(signal) : undefined;
  };
  const matching: CrossSourceMatching = {
    alternatives(track, options) {
      return scope.run(async (request) => {
        const query = [track.title, track.artists[0]].filter(Boolean).join(' ').trim();
        if (!query) return {candidates: [], failures: []};
        const sources = ctx.sources.list().filter(({id}) => id !== track.ref.sourceId);
        const results = await Promise.allSettled(
          sources.map(async (source) => {
            const {tracks} = await scope.run(
              (signal) => source.search(query, {signal, requestPermission: false}),
              request,
            );
            return ctx.sources.get(source.id) === source
              ? tracks.filter(({ref}) => ref.sourceId === source.id)
              : [];
          }),
        );
        request.throwIfAborted();
        const candidates = matchingRecordings(
          track,
          results.flatMap((result) => (result.status === 'fulfilled' ? result.value : [])),
        );
        const failures = results.flatMap((result, index) =>
          result.status === 'rejected' && ctx.sources.get(sources[index].id) === sources[index]
            ? [
                {
                  sourceId: sources[index].id,
                  message:
                    result.reason instanceof Error ? result.reason.message : String(result.reason),
                },
              ]
            : [],
        );
        return {candidates, failures};
      }, options?.signal);
    },
    lyrics(track, {signal, provider}) {
      return scope.run(async (request) => {
        if (provider === 'lrclib') return searchLrcLib(track, request);
        const singer = getSinger(track);
        const artist = typeof singer === 'string' ? singer : singer?.[0]?.name;
        const query = [getSong(track), artist].filter(Boolean).join(' ');
        if (!query) return emptyLyrics();
        const neteaseApi = track.api === 'netEase' ? undefined : netease(request);
        if (neteaseApi) {
          const response = await neteaseApi.search({keywords: query});
          if (response.code !== 200 || !response.result) throw new Error('网易云搜索响应无效');
          const {songs, songCount} = response.result;
          if (!Array.isArray(songs) && songCount !== 0) throw new Error('网易云搜索响应缺少歌曲');
          const match = findMatchingTrack(track, songs ?? []);
          if (match) {
            const lyrics = await readNeteaseLyrics(neteaseApi, match);
            if (lyrics?.lyric.length) return {...lyrics, sourceId: 'org.openrewind.netease'};
          }
        }
        const qqApi = track.api === 'qqMusic' ? undefined : qqmusic(request);
        if (!qqApi) return emptyLyrics();
        const songs = await qqApi.searchSong(query);
        if (!Array.isArray(songs)) throw new Error('QQ 音乐搜索响应无效');
        const match = findMatchingTrack(track, songs);
        const id = match?.mid ?? match?.songmid;
        return match && id
          ? {
              ...(await readQQLyrics(qqApi, id, getSong(match))),
              sourceId: 'org.openrewind.qqmusic',
            }
          : emptyLyrics();
      }, signal);
    },
    localMatches(tracks, {signal}) {
      return scope.run(async (request) => {
        const local = ctx.sources.get('org.openrewind.local');
        if (!local) return [];
        const {tracks: media} = await local.search('', {signal: request, requestPermission: false});
        const byTitle = new Map<string, string>();
        const byTitleAndArtist = new Map<string, string>();
        for (const track of media) {
          const path = track.catalogTrack?.path;
          if ((track.durationMs ?? 0) <= 60000 || !path) continue;
          const artist = track.artists.join(' / ');
          byTitleAndArtist.set(JSON.stringify([track.title, artist]), path);
          byTitle.set(track.title, path);
        }
        return tracks.map((track) => {
          const title = getSong(track);
          const artists = getSinger(track);
          if (!title || !Array.isArray(artists) || !artists.length) return;
          const artist = artists[0].name;
          return (
            byTitleAndArtist.get(JSON.stringify([title, artist])) ??
            byTitle.get(artist + ' - ' + title)
          );
        });
      }, signal);
    },
  };
  ctx.provide('crossSource', matching);
}

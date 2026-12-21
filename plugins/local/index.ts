// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import type {LocalMediaLibrary, Track} from '@openrewind/music';
import {parseTimedLyrics} from '@openrewind/music';
import {NativeModules, PermissionsAndroid, Platform} from 'react-native';
import {createRequestScope} from '../../src/host/shared/requests';

export const manifest = {
  id: 'org.openrewind.local',
  name: '本地音乐',
  version: '1.0.0',
  apiVersion: 1,
} as const;
export const name = manifest.id;
export const inject = ['sources'];

interface MediaTrack {
  id: string;
  title: string;
  singer: string;
  album: string;
  duration: number;
  albumId: string;
  artistId: string;
  path: string;
}
const media = NativeModules.RNMediaStore as {
  getPlayList(): Promise<{data: MediaTrack[]}>;
  searchMusic(query: string, afterId: string): Promise<{data: MediaTrack[]}>;
  getEntityTracks(kind: 'artist' | 'album', id: string): Promise<{data: MediaTrack[]}>;
  getRecentMusic(): Promise<{data: MediaTrack[]}>;
  getAudio(id: string): Promise<{uri: string; mimeType: string}>;
  getLyrics(id: string): Promise<{text: string; embedded: boolean} | null>;
  getArtWork(albumId: string): Promise<string>;
  deleteAudio(id: string): Promise<boolean>;
};
const midiTypes = new Set(['audio/midi', 'audio/x-midi', 'audio/sp-midi']);

const audioPermission = () =>
  Number(Platform.Version) >= 33
    ? PermissionsAndroid.PERMISSIONS.READ_MEDIA_AUDIO
    : PermissionsAndroid.PERMISSIONS.READ_EXTERNAL_STORAGE;

export class AudioPermissionError extends Error {
  constructor(readonly blocked: boolean) {
    super('未获得读取本地音乐权限');
  }
}
async function permission(signal: AbortSignal) {
  signal.throwIfAborted();
  const audio = audioPermission();
  if (!(await PermissionsAndroid.check(audio))) {
    signal.throwIfAborted();
    const result = await PermissionsAndroid.request(audio);
    if (result !== PermissionsAndroid.RESULTS.GRANTED)
      throw new AudioPermissionError(result === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN);
  }
  signal.throwIfAborted();
}

function toTrack(item: MediaTrack): Track {
  const singer = item.singer === '<unknown>' ? '' : item.singer;
  const album = item.album === '<unknown>' ? '' : item.album;
  return {
    ref: {sourceId: manifest.id, trackId: item.id},
    title: item.title,
    artists: singer ? [singer] : [],
    album,
    durationMs: item.duration,
    ...(item.albumId ? {artwork: 'content://media/external/audio/albumart/' + item.albumId} : {}),
    catalogTrack: {
      ...item,
      singer,
      album,
      api: 'local',
      artists: singer ? [{id: item.artistId, name: singer}] : [],
    },
  };
}

async function entityTracks(kind: 'artist' | 'album', id: string, {signal}: {signal: AbortSignal}) {
  if (!/^[1-9]\d*$/.test(id)) throw new Error('本地媒体分组标识无效');
  await permission(signal);
  const {data} = await media.getEntityTracks(kind, id);
  signal.throwIfAborted();
  return data.map(toTrack);
}

async function writePermission(signal: AbortSignal) {
  signal.throwIfAborted();
  if (Number(Platform.Version) > 28) return;
  const storage = PermissionsAndroid.PERMISSIONS.WRITE_EXTERNAL_STORAGE;
  if (
    !(await PermissionsAndroid.check(storage)) &&
    (await PermissionsAndroid.request(storage)) !== PermissionsAndroid.RESULTS.GRANTED
  )
    throw new Error('需要媒体文件保存权限');
  signal.throwIfAborted();
}

export function apply(ctx: Context) {
  const requests = createRequestScope(ctx);
  ctx.provide('localMedia', {
    recent({signal}) {
      return requests.run(async (operation) => {
        if (!(await PermissionsAndroid.check(audioPermission()))) return [];
        operation.throwIfAborted();
        const {data} = await media.getRecentMusic();
        operation.throwIfAborted();
        return data.map(toTrack);
      }, signal);
    },
    artwork(albumId, {signal}) {
      return requests.run(() => media.getArtWork(albumId), signal);
    },
    remove(trackId, {signal}) {
      return requests.run(async (operation) => {
        if (!/^\d+$/.test(trackId)) throw new Error('本地曲目标识无效');
        await writePermission(operation);
        operation.throwIfAborted();
        return media.deleteAudio(trackId);
      }, signal);
    },
  } satisfies LocalMediaLibrary);
  ctx.sources.register({
    id: manifest.id,
    name: manifest.name,
    trackActions: ['artist', 'album', 'deleteLocal'],
    lyrics(trackId, {signal}) {
      return requests.run(async (request) => {
        if (!/^[1-9]\d*$/.test(trackId)) throw new Error('本地曲目标识无效');
        if (!(await PermissionsAndroid.check(audioPermission())))
          throw new AudioPermissionError(false);
        request.throwIfAborted();
        const result = await media.getLyrics(trackId);
        request.throwIfAborted();
        const lyric = result ? parseTimedLyrics(result.text) : [];
        if (!lyric.length && result?.embedded) {
          const lines = result.text
            .split(/\r\n?|\n/)
            .filter((line) => line.trim())
            .map((txt) => ({txt}));
          return {lyric: lines, hasTrans: false};
        }
        return {lyric, hasTrans: lyric.some((row) => !!row.trans)};
      }, signal);
    },
    entityTracks,
    artistDetails: {
      async read(id, signal) {
        const tracks = await entityTracks('artist', id, {signal});
        return {tracks, title: tracks[0]?.artists[0]};
      },
    },
    albumDetails: {
      async read(id, signal) {
        const tracks = await entityTracks('album', id, {signal});
        const first = tracks[0];
        const artist = first?.catalogTrack?.artists?.[0];
        return {
          tracks,
          title: first?.album,
          artwork: first?.artwork,
          artist: artist?.name,
          artistPage:
            artist?.id == null
              ? undefined
              : {
                  sourceId: manifest.id,
                  id: String(artist.id),
                  title: artist.name ?? undefined,
                },
        };
      },
    },
    async search(query, {signal, cursor, requestPermission = true}) {
      if (requestPermission) await permission(signal);
      else {
        signal.throwIfAborted();
        if (!(await PermissionsAndroid.check(audioPermission()))) return {tracks: []};
        signal.throwIfAborted();
      }
      const term = query.trim();
      if (cursor !== undefined && (!term || !/^\d+$/.test(cursor)))
        throw new Error('本地音乐搜索游标无效');
      const {data} = term
        ? await media.searchMusic(term, cursor ?? '0')
        : await media.getPlayList();
      signal.throwIfAborted();
      if (term && data.length > 50)
        return {tracks: data.slice(0, 50).map(toTrack), cursor: data[49].id};
      return {tracks: data.map(toTrack)};
    },
    async resolve(trackId, {signal}) {
      if (!/^\d+$/.test(trackId)) throw new Error('本地曲目标识无效');
      await permission(signal);
      const audio = await media.getAudio(trackId);
      return {
        kind: midiTypes.has(audio.mimeType.toLowerCase()) ? 'media.midi' : 'media.uri',
        payload: {uri: audio.uri},
      };
    },
  });
  ctx.inject(['ui', 'rewindUi'], async (scope) => {
    const {registerLocalViews} = await import('./view');
    registerLocalViews(scope);
  });
}

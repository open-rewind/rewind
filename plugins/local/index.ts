// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import type {LocalMediaLibrary, Track} from '@openrewind/music';
import {NativeModules, PermissionsAndroid, Platform} from 'react-native';
import {scopeSource} from '../../src/host/shared/source';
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
  path: string;
}
const media = NativeModules.RNMediaStore as {
  getPlayList(): Promise<{data: MediaTrack[]}>;
  getAudio(id: string): Promise<{uri: string; mimeType: string}>;
  getArtWork(albumId: string): Promise<string>;
  deleteAudio(id: string): Promise<boolean>;
};
const midiTypes = new Set(['audio/midi', 'audio/x-midi', 'audio/sp-midi']);

async function permission(signal: AbortSignal) {
  signal.throwIfAborted();
  const audio =
    Number(Platform.Version) >= 33
      ? PermissionsAndroid.PERMISSIONS.READ_MEDIA_AUDIO
      : PermissionsAndroid.PERMISSIONS.READ_EXTERNAL_STORAGE;
  if (
    !(await PermissionsAndroid.check(audio)) &&
    (await PermissionsAndroid.request(audio)) !== PermissionsAndroid.RESULTS.GRANTED
  )
    throw new Error('未获得读取本地音乐权限');
  signal.throwIfAborted();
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
  ctx.sources.register(
    scopeSource(ctx, {
      id: manifest.id,
      name: manifest.name,
      trackActions: ['deleteLocal'],
      async search(query, {signal}) {
        await permission(signal);
        const {data} = await media.getPlayList();
        signal.throwIfAborted();
        const text = query.trim().toLocaleLowerCase();
        const tracks: Track[] = data
          .filter(
            (item) =>
              !text ||
              [item.title, item.singer, item.album].some((value) =>
                value.toLocaleLowerCase().includes(text),
              ),
          )
          .map((item) => ({
            ref: {sourceId: manifest.id, trackId: item.id},
            title: item.title,
            artists: item.singer ? [item.singer] : [],
            album: item.album,
            durationMs: item.duration,
            ...(item.albumId
              ? {artwork: 'content://media/external/audio/albumart/' + item.albumId}
              : {}),
            catalogTrack: {...item, api: 'local'},
          }));
        return {tracks};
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
    }),
  );
  ctx.inject(['ui', 'rewindUi'], async (scope) => {
    const {registerLocalViews} = await import('./view');
    registerLocalViews(scope);
  });
}

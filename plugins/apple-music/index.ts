// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import type {MusicSource, Track} from '@openrewind/music';
import {DeviceEventEmitter, NativeModules} from 'react-native';
import {createRequestScope} from '../../src/host/shared/requests';
import {appleBackend, kind, type ApplePlayer} from './backend';
import {resolveAppleLink} from './links';

export const manifest = {
  id: 'org.openrewind.apple-music',
  name: 'Apple Music',
  version: '1.0.0',
  apiVersion: 1,
} as const;
export const name = manifest.id;
export const inject = ['sources', 'backends'];

interface AppleItem {
  id: string;
  title: string;
  artist?: string | null;
  album?: string | null;
  artwork?: string | null;
  durationMs?: number;
}
interface AppleBridge extends ApplePlayer {
  search(id: string, query: string): Promise<AppleItem[]>;
  cancelSearch(id: string): void;
}

function toTrack(item: AppleItem): Track {
  return {
    ref: {sourceId: name, trackId: item.id},
    title: item.title,
    artists: item.artist ? [item.artist] : [],
    album: item.album ?? undefined,
    artwork: item.artwork ?? undefined,
    durationMs: item.durationMs,
  };
}

export function apply(ctx: Context) {
  const native = NativeModules.RewindAppleMusic as AppleBridge;
  if (!native) throw new Error('请更新回听以使用 Apple Music');
  const scope = createRequestScope(ctx);
  let serial = 0;
  const source: MusicSource = {
    id: name,
    name: manifest.name,
    async search(query, {signal}) {
      signal.throwIfAborted();
      if (!query.trim()) return {tracks: []};
      return scope.run(async (request) => {
        const id = Date.now() + '/' + ++serial;
        const cancel = () => native.cancelSearch(id);
        request.addEventListener('abort', cancel, {once: true});
        try {
          const items = await native.search(id, query.trim());
          request.throwIfAborted();
          return {tracks: items.map(toTrack)};
        } finally {
          request.removeEventListener('abort', cancel);
        }
      }, signal);
    },
    async resolve(trackId, {signal}) {
      signal.throwIfAborted();
      if (!/^[1-9]\d*$/.test(trackId)) throw new Error('Apple Music 曲目标识无效');
      return {kind, payload: trackId};
    },
    resolveLink(url, {signal}) {
      return scope.run((request) => resolveAppleLink(url, request, source.search), signal);
    },
  };
  const player = appleBackend(name, native, (listener) =>
    DeviceEventEmitter.addListener('rewind.appleMusic', listener),
  );
  ctx.effect(() => player.dispose);
  ctx.backends.register(player.backend);
  ctx.sources.register(source);
}

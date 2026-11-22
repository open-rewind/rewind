// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import type {PlaybackBackend, PlaybackSession, SessionSnapshot} from '@openrewind/music';
import {DeviceEventEmitter, NativeModules} from 'react-native';
import {z} from 'zod';

export const manifest = {
  id: 'org.openrewind.media-engine',
  name: 'Media3 播放后端',
  version: '1.0.0',
  apiVersion: 3,
} as const;
export const name = 'media-engine';
export const inject = ['backends'];

interface NativePlayback {
  readonly packageName: string;
  prepare(id: string, endpoint: string, media: string): Promise<string>;
  play(id: string): Promise<void>;
  pause(id: string): Promise<void>;
  seek(id: string, positionMs: number): Promise<void>;
  release(id: string): Promise<void>;
}
const native = NativeModules.RewindPlayback as NativePlayback;
export const Config = z.object({
  packageName: z.string().min(1).default(native.packageName),
  serviceName: z.string().min(1).default('io.github.openrewind.mediaengine.MediaEngineService'),
  resourceKind: z.string().min(1).default('media.uri'),
  backendId: z.string().min(1).optional(),
  name: z.string().min(1).default('Media3'),
});
export type Config = z.infer<typeof Config>;
const resourcePayload = z.object({uri: z.string().min(1)});
const stateSchema = z.object({
  status: z.enum(['ready', 'playing', 'paused', 'ended', 'error']),
  positionMs: z.number().nonnegative(),
  durationMs: z.number().nonnegative().optional(),
  error: z.string().optional(),
});
let sequence = 0;

export function apply(ctx: Context, config: Config) {
  const sessions = new Set<{id: string; isActive(): boolean; dispose(): Promise<void>}>();
  const endpoint = JSON.stringify({
    packageName: config.packageName,
    serviceName: config.serviceName,
  });
  const backend: PlaybackBackend = {
    id: config.backendId ?? ctx.pluginId,
    name: config.name,
    supports: (kind) => kind === config.resourceKind,
    async prepare(resource, {signal, track}) {
      if (signal.aborted) throw new Error('播放准备已取消');
      const {uri} = resourcePayload.parse(resource.payload);
      const id = `${ctx.pluginId}/${Date.now()}/${++sequence}`;
      let disposed = false;
      let state: SessionSnapshot = {status: 'ready', positionMs: 0};
      const listeners = new Set<() => void>();
      const events = DeviceEventEmitter.addListener(
        'rewind.playback',
        (event: {sessionId: string; type: string; snapshot?: string}) => {
          if (disposed || event.sessionId !== id || event.type !== 'state') return;
          state = stateSchema.parse(JSON.parse(event.snapshot!));
          listeners.forEach((listener) => listener());
        },
      );
      let release: Promise<void> | undefined;
      const session: Omit<PlaybackSession, 'dispose'> & {
        id: string;
        isActive(): boolean;
        dispose(): Promise<void>;
      } = {
        id,
        isActive: () => !disposed,
        snapshot: () => state,
        subscribe(listener) {
          listeners.add(listener);
          return () => {
            listeners.delete(listener);
          };
        },
        play: () => native.play(id),
        pause: () => native.pause(id),
        seek: (positionMs) => native.seek(id, positionMs),
        dispose() {
          if (release) return release;
          disposed = true;
          events.remove();
          listeners.clear();
          signal.removeEventListener('abort', abort);
          release = native.release(id).finally(() => sessions.delete(session));
          return release;
        },
      };
      const abort = () => {
        void session.dispose().catch((error: unknown) => console.error('释放播放会话失败', error));
      };
      signal.addEventListener('abort', abort);
      sessions.add(session);
      try {
        state = stateSchema.parse(
          JSON.parse(
            await native.prepare(
              id,
              endpoint,
              JSON.stringify({
                uri,
                sourceId: track.ref.sourceId,
                trackId: track.ref.trackId,
                title: track.title,
                artists: track.artists,
                album: track.album,
                artwork: track.artwork,
              }),
            ),
          ),
        );
        if (disposed || signal.aborted) throw new Error('播放准备已取消');
        return session;
      } catch (error) {
        await session.dispose();
        throw error;
      }
    },
  };
  ctx.effect(() => ctx.backends.register(backend));
  ctx.effect(
    () => () =>
      Promise.all([...sessions].map((session) => session.dispose())).then(() => undefined),
  );
  ctx.inject(['playback'], (bound) => {
    const listener = DeviceEventEmitter.addListener(
      'rewind.playback',
      (event: {sessionId: string; type: string; command?: string}) => {
        if (
          event.type !== 'command' ||
          ![...sessions].some((session) => session.id === event.sessionId && session.isActive())
        )
          return;
        const command =
          event.command === 'nextTrack'
            ? bound.playback.next
            : event.command === 'previousTrack'
              ? bound.playback.previous
              : undefined;
        if (command)
          void command
            .call(bound.playback)
            .catch((error: unknown) => console.error('系统播放操作失败', error));
      },
    );
    return () => listener.remove();
  });
}

// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {PlaybackBackend, PlaybackSession, SessionSnapshot} from '@openrewind/music';

export const kind = 'media.apple-music';
export interface ApplePlayer {
  start(id: string, trackId: string, positionMs: number): Promise<void>;
  command(
    id: string,
    action: 'play' | 'pause' | 'seek' | 'release',
    positionMs: number,
  ): Promise<void>;
}

export type AppleEvent = SessionSnapshot & {sessionId: string};
type Listen = (receive: (event: AppleEvent) => void) => {remove(): void};
let serial = 0;

export function appleBackend(id: string, player: ApplePlayer, listen: Listen) {
  const sessions = new Set<PlaybackSession>();
  const backend: PlaybackBackend = {
    id,
    name: 'Apple Music',
    supports: (value) => value === kind,
    async prepare(resource, {track, signal}) {
      signal.throwIfAborted();
      const {sourceId, trackId} = track.ref;
      if (sourceId !== id || resource.kind !== kind || resource.payload !== trackId)
        throw new Error('Apple Music 播放资源与歌曲不匹配');

      // 恢复队列只记住位置，发送曲目 ID 会让官方客户端直接开始播放。
      let state: SessionSnapshot = {status: 'ready', positionMs: 0, durationMs: track.durationMs};
      let active: string | undefined;
      let release: Promise<void> | undefined;
      const listeners = new Set<() => void>();
      const events = listen(({sessionId, ...snapshot}) => {
        if (release || !active || sessionId !== active) return;
        state = {...snapshot, durationMs: snapshot.durationMs ?? state.durationMs};
        if (state.status === 'ended' || state.status === 'error') active = undefined;
        listeners.forEach((listener) => listener());
      });
      const session: PlaybackSession = {
        snapshot: () => state,
        subscribe(listener) {
          listeners.add(listener);
          return () => {
            listeners.delete(listener);
          };
        },
        async play() {
          signal.throwIfAborted();
          if (release) throw new Error('Apple Music 播放会话已结束');
          if (active) return player.command(active, 'play', 0);
          active = id + '/' + Date.now() + '/' + ++serial;
          await player.start(active, trackId, state.status === 'ended' ? 0 : state.positionMs);
        },
        async pause() {
          if (active) await player.command(active, 'pause', 0);
        },
        async seek(positionMs) {
          if (active) await player.command(active, 'seek', positionMs);
          else state = {...state, status: 'ready', positionMs};
        },
        dispose() {
          if (!release) {
            events.remove();
            listeners.clear();
            release = (active ? player.command(active, 'release', 0) : Promise.resolve()).finally(
              () => sessions.delete(session),
            );
          }
          return release;
        },
      };
      sessions.add(session);
      return session;
    },
  };
  return {
    backend,
    dispose: async () => {
      await Promise.all([...sessions].map((session) => session.dispose()));
    },
  };
}

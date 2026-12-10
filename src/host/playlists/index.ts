// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {Context, Service, type PluginManifest} from '@openrewind/core';
import type {Track, TrackRef, Playlist, PlaylistCollection} from '@openrewind/music';
export type {Playlist, PlaylistCollection} from '@openrewind/music';
import {trackKey} from '../music-library';

const storageKey = 'device-playlists';

export const manifest = {
  id: 'org.openrewind.playlists',
  name: '本地歌单',
  version: '1.0.0',
  apiVersion: 1,
} satisfies PluginManifest;
export const name = 'playlists';
export const inject = ['ui', 'storage'];

class LocalPlaylists extends Service implements PlaylistCollection {
  private readonly data: {
    value: readonly Playlist[];
    sequence: number;
    pending: Promise<void>;
    closed: boolean;
    playback?: (tracks: readonly Track[], index: number) => Promise<void>;
  } = {
    value: [],
    sequence: 0,
    pending: Promise.resolve(),
    closed: false,
  };
  private readonly listeners = new Set<() => void>();
  private readonly persist: (value: readonly Playlist[]) => Promise<void>;

  constructor(ctx: Context, initial: readonly Playlist[]) {
    super(ctx, 'playlists');
    this.data.value = initial;
    this.persist = (value) => ctx.storage.set(storageKey, value);
    ctx.effect(() => async () => {
      this.data.closed = true;
      await this.data.pending;
      this.listeners.clear();
    });
  }

  snapshot() {
    return this.data.value;
  }

  subscribe(listener: () => void) {
    const dispose = this.ctx.effect(() => {
      this.listeners.add(listener);
      return () => {
        this.listeners.delete(listener);
      };
    });
    return () => {
      void dispose();
    };
  }

  connectPlayback(playback: (tracks: readonly Track[], index: number) => Promise<void>) {
    this.data.playback = playback;
    for (const listener of this.listeners) listener();
    return () => {
      this.data.playback = undefined;
      for (const listener of this.listeners) listener();
    };
  }

  canPlay() {
    return this.data.playback !== undefined;
  }

  play(id: string, index: number) {
    const playlist = this.data.value.find((item) => item.id === id);
    if (!playlist) return Promise.reject(new Error('歌单不存在'));
    if (!this.data.playback) return Promise.reject(new Error('播放服务未启用'));
    return this.data.playback(playlist.tracks, index);
  }

  private update(transform: (value: readonly Playlist[]) => readonly Playlist[]) {
    if (this.data.closed) return Promise.reject(new Error('歌单插件已停用'));
    const task = this.data.pending.then(async () => {
      const next = transform(this.data.value);
      if (next === this.data.value) return;
      await this.persist(next);
      this.data.value = next;
      for (const listener of this.listeners) listener();
    });
    // 调用者接收本次失败，后续编辑仍可重试写入。
    this.data.pending = task.then(
      () => {},
      () => {},
    );
    return task;
  }

  async create(title: string, artwork?: string) {
    const trimmed = title.trim();
    if (!trimmed) throw new Error('请输入歌单名称');
    const playlist: Playlist = {
      id: `${Date.now()}-${++this.data.sequence}`,
      title: trimmed,
      artwork,
      tracks: [],
    };
    await this.update((value) => [...value, playlist]);
    return playlist;
  }

  remove(id: string) {
    return this.update((value) => value.filter((playlist) => playlist.id !== id));
  }

  replace(playlists: readonly (Omit<Playlist, 'id'> & {id?: string})[]) {
    return this.update(() => {
      const ids = new Set<string>();
      return playlists.map((playlist) => {
        const title = playlist.title.trim();
        if (!title) throw new Error('请输入歌单名称');
        const id = playlist.id ?? `${Date.now()}-${++this.data.sequence}`;
        if (ids.has(id)) throw new Error('歌单标识重复');
        ids.add(id);
        return {...playlist, id, title, tracks: [...playlist.tracks]};
      });
    });
  }

  private editTracks(id: string, transform: (tracks: readonly Track[]) => readonly Track[]) {
    return this.update((value) => {
      const target = value.find((playlist) => playlist.id === id);
      if (!target) throw new Error('歌单不存在');
      const tracks = transform(target.tracks);
      return tracks === target.tracks
        ? value
        : value.map((playlist) => (playlist === target ? {...playlist, tracks} : playlist));
    });
  }

  async add(id: string, input: Track | readonly Track[], position: 'start' | 'end' = 'end') {
    const tracks = 'ref' in input ? [input] : input;
    const additions = new Map(tracks.map((track) => [trackKey(track.ref), track]));
    if (!additions.size) return;
    await this.editTracks(id, (current) => {
      if (position === 'start')
        return [
          ...additions.values(),
          ...current.filter((track) => !additions.has(trackKey(track.ref))),
        ];
      for (const track of current) additions.delete(trackKey(track.ref));
      return additions.size ? [...current, ...additions.values()] : current;
    });
    const library = this.ctx.get('musicLibrary');
    if (!library) return;
    try {
      const {readSettings} = await import('../shared/rewind-ui/settings/preferences');
      if ((await readSettings()).addPlaylistSongsToLibrary.on) await library.setAdded(tracks, true);
    } catch (cause) {
      throw new Error(
        '已加入歌单，自动加入资料库失败：' +
          (cause instanceof Error ? cause.message : String(cause)),
        {cause},
      );
    }
  }

  removeTrack(id: string, input: Track | readonly Track[]) {
    const tracks = 'ref' in input ? [input] : input;
    const keys = new Set(tracks.map((track) => trackKey(track.ref)));
    return this.editTracks(id, (current) => {
      const remaining = current.filter((track) => !keys.has(trackKey(track.ref)));
      return remaining.length === current.length ? current : remaining;
    });
  }

  replaceTrack(id: string, previous: TrackRef, next: Track) {
    return this.editTracks(id, (tracks) => {
      const previousKey = trackKey(previous);
      const nextKey = trackKey(next.ref);
      const index = tracks.findIndex(({ref}) => trackKey(ref) === previousKey);
      if (index < 0) throw new Error('歌单曲目不存在');
      if (previousKey === nextKey) return tracks;
      if (tracks.some(({ref}) => trackKey(ref) === nextKey))
        throw new Error('歌单已包含该音源版本');
      return tracks.map((track, position) => (position === index ? next : track));
    });
  }

  moveTrack(id: string, target: TrackRef, offset: -1 | 1) {
    return this.editTracks(id, (tracks) => {
      const index = tracks.findIndex(({ref}) => trackKey(ref) === trackKey(target));
      const next = index + offset;
      if (index < 0 || next < 0 || next >= tracks.length) return tracks;
      const reordered = [...tracks];
      [reordered[index], reordered[next]] = [reordered[next], reordered[index]];
      return reordered;
    });
  }
}

export async function apply(ctx: Context) {
  const initial = await ctx.storage.get<readonly Playlist[]>(storageKey, []);
  const playlists = new LocalPlaylists(ctx, initial);
  ctx.inject(['playback', 'queue'], (scope) => {
    scope.effect(() =>
      playlists.connectPlayback(async (tracks, index) => {
        scope.queue.replace(tracks, index);
        await scope.playback.play();
      }),
    );
  });
}

// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {Context, Service, type PluginManifest} from '@openrewind/core';
import type {Track, Playlist, PlaylistCollection} from '@openrewind/music';
export type {Playlist, PlaylistCollection} from '@openrewind/music';
import {AddToPlaylist, PlaylistsPage} from './view';

export const manifest = {
  id: 'org.openrewind.playlists',
  name: '本地歌单',
  version: '1.0.0',
  apiVersion: 1,
} satisfies PluginManifest;
export const name = 'playlists';
export const inject = ['ui', 'storage'];

function sameTrack(left: Track, right: Track) {
  return left.ref.sourceId === right.ref.sourceId && left.ref.trackId === right.ref.trackId;
}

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
    this.persist = (value) => ctx.storage.set('playlists', value);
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

  create(title: string) {
    const trimmed = title.trim();
    if (!trimmed) return Promise.reject(new Error('请输入歌单名称'));
    return this.update((value) => [
      ...value,
      {
        id: `${Date.now()}-${++this.data.sequence}`,
        title: trimmed,
        tracks: [],
      },
    ]);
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

  async add(id: string, track: Track) {
    const library = this.ctx.get('musicLibrary');
    const alsoAdd =
      library &&
      (await (await import('../shared/rewind-ui/settings/preferences')).readSettings())
        .addPlaylistSongsToLibrary.on;
    await this.update((value) => {
      if (!value.some((playlist) => playlist.id === id)) throw new Error('歌单不存在');
      return value.map((playlist) =>
        playlist.id !== id || playlist.tracks.some((item) => sameTrack(item, track))
          ? playlist
          : {...playlist, tracks: [...playlist.tracks, track]},
      );
    });
    if (alsoAdd) await library.setAdded(track, true);
  }

  removeTrack(id: string, track: Track) {
    return this.update((value) =>
      value.map((playlist) =>
        playlist.id === id
          ? {...playlist, tracks: playlist.tracks.filter((item) => !sameTrack(item, track))}
          : playlist,
      ),
    );
  }
}

export async function apply(ctx: Context) {
  const initial = await ctx.storage.get<readonly Playlist[]>('playlists', []);
  const playlists = new LocalPlaylists(ctx, initial);
  ctx.ui.registerPage({
    id: 'playlists',
    title: '歌单',
    location: 'hidden',
    component: PlaylistsPage,
  });
  ctx.inject(['playback', 'queue'], (scope) => {
    scope.effect(() =>
      playlists.connectPlayback(async (tracks, index) => {
        scope.queue.replace(tracks, index);
        await scope.playback.play();
      }),
    );
    scope.ui.registerSlot('detail.actions', {id: 'playlists.add', component: AddToPlaylist});
  });
  ctx.inject(['rewindUi', 'sources'], async (scope) => {
    const {registerPlaylistViews} = await import('./rewind/view');
    registerPlaylistViews(scope);
  });
}

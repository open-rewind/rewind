// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import type {MusicAccount, MusicAccountProfile, MusicAccountState} from '@openrewind/music';
import type Storage from 'react-native-storage';
import type {OnlineProvider} from './services/providers';
import type {TrackId} from './services/track';
import type {NeteaseAccount, Playlist, PlaylistCache} from '../rewind-ui/storage/models';

export interface CatalogAccountState extends MusicAccountState {
  loginProfile?: MusicAccountProfile & {signature?: string};
  playlists?: Playlist[];
  likes?: TrackId[];
  playlistCache?: PlaylistCache[];
  charts?: Playlist[];
}

export interface CatalogAccountOptions {
  key: OnlineProvider;
  readonly page: string;
  home?: CatalogHome;
}

export function samePlaylistUser(a?: NeteaseAccount | null, b?: NeteaseAccount | null) {
  return a?.userId != null && b?.userId != null && String(a.userId) === String(b.userId);
}

export interface CatalogHome {
  readonly label: string;
  readonly image: string;
  readonly emptyLabel: string;
  readonly order: number;
  openPlaylist(item: Playlist, index: number, profile?: NeteaseAccount): void;
  displayPlaylist(
    item: Playlist,
    owner?: MusicAccountProfile,
  ): {title?: string | null; img?: string; subtitle?: string; ownership?: 'owned' | 'saved'};
  refresh(
    state: Readonly<CatalogAccountState>,
    sort: boolean,
    signal: AbortSignal,
  ): Promise<Pick<CatalogAccountState, 'playlists' | 'likes'> | undefined>;
  onOpen?(state: Readonly<CatalogAccountState>, signal: AbortSignal): Promise<void>;
}

export function preservePlaylistOrder(
  previous: Playlist[] | undefined,
  next: Playlist[],
  enabled: boolean,
  id: (item: Playlist) => TrackId | undefined,
) {
  if (!enabled || !previous?.length || previous.length !== next.length) return next;
  const fresh = new Map(next.map((item) => [id(item)?.toString(), item]));
  const ordered: Playlist[] = [];
  for (const item of previous) {
    const key = id(item)?.toString();
    const match = fresh.get(key);
    if (key === undefined || !match) return next;
    ordered.push(match);
    fresh.delete(key);
  }
  return ordered;
}

const catalogAccount = Symbol.for('org.openrewind.catalog-account');

export interface CatalogAccount extends CatalogAccountOptions, MusicAccount {
  readonly [catalogAccount]: true;
  snapshot(): Readonly<CatalogAccountState>;
  update(change: (current: Readonly<CatalogAccountState>) => CatalogAccountState): Promise<void>;
}

export function isCatalogAccount(account: MusicAccount): account is CatalogAccount {
  return catalogAccount in account;
}

export async function readLegacy<T extends object>(storage: Storage, key: string) {
  try {
    const value = await storage.load<unknown>({key});
    if (!value || typeof value !== 'object') throw new Error('存储数据格式无效：' + key);
    return value as T;
  } catch (error) {
    if (error instanceof Error && error.name === 'NotFoundError') return undefined;
    throw error;
  }
}

const accountKey = 'catalog-account';

export async function openCatalogAccount(ctx: Context, options: CatalogAccountOptions) {
  const storage = ctx.storage;
  let active = true;
  let pending = Promise.resolve();
  ctx.effect(() => async () => {
    active = false;
    await pending;
  });
  const check = () => {
    if (!active) throw new Error('音源账号存储已停止');
  };
  let state = await storage.get<CatalogAccountState>(accountKey, {});
  const listeners = new Set<() => void>();
  check();
  return {
    ...options,
    [catalogAccount]: true,
    id: ctx.pluginId,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    snapshot: () => state,
    update(change) {
      const result = pending.then(async () => {
        check();
        const next = change(state);
        if (next === state) return;
        await storage.set(accountKey, next);
        state = next;
        for (const listener of listeners) listener();
      });
      pending = result.catch(() => {});
      return result;
    },
  } satisfies CatalogAccount;
}

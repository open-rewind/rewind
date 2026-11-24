// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import type {Registry} from '@openrewind/music';
import type Storage from 'react-native-storage';
import type {OnlineProvider} from './services/providers';
import type {TrackId} from './services/track';
import type {NeteaseAccount, Playlist, PlaylistCache} from '../rewind-ui/storage/models';
import keys from '../rewind-ui/storage/keys';

export interface CatalogAccountState {
  profile?: NeteaseAccount;
  loginProfile?: NeteaseAccount;
  playlists?: Playlist[];
  likes?: TrackId[];
  playlistCache?: PlaylistCache[];
  charts?: Playlist[];
  otherUsers?: NeteaseAccount[];
}

export interface CatalogAccountOptions {
  key: OnlineProvider;
  page: string;
  migrateDetails?(legacy: Storage): Promise<Partial<CatalogAccountState>>;
  home?: CatalogHome;
}

export function samePlaylistUser(a?: NeteaseAccount | null, b?: NeteaseAccount | null) {
  return a?.userId != null && b?.userId != null && String(a.userId) === String(b.userId);
}

export function playlistUsers(state: Readonly<CatalogAccountState>) {
  const users: NeteaseAccount[] = [];
  for (const profile of [state.profile, ...(state.otherUsers ?? [])]) {
    if (profile?.userId != null && !users.some((item) => samePlaylistUser(item, profile)))
      users.push(profile);
  }
  return users;
}

export interface CatalogHome {
  readonly label: string;
  readonly image: string;
  readonly emptyLabel: string;
  readonly order: number;
  openPlaylist(item: Playlist, index: number, profile?: NeteaseAccount): void;
  displayPlaylist(item: Playlist): {title?: string | null; img?: string; subtitle?: string};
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
  return previous.map((item) => next.find((match) => id(match) === id(item)) ?? item);
}

export interface CatalogAccount extends CatalogAccountOptions {
  readonly id: string;
  snapshot(): Readonly<CatalogAccountState>;
  update(change: (current: Readonly<CatalogAccountState>) => CatalogAccountState): Promise<void>;
}

declare module 'cordis' {
  interface Context {
    catalogAccounts: Registry<CatalogAccount>;
  }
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
  let current = await storage.get<CatalogAccountState | null>(accountKey, null);
  check();
  if (current === null) {
    const legacy = ctx.rewindUi.storage;
    const [profiles, playlists, likes, details] = await Promise.all([
      readLegacy<Record<string, NeteaseAccount>>(legacy, keys.userInfo),
      readLegacy<Record<string, Playlist[]>>(legacy, keys.playlist),
      readLegacy<Record<string, TrackId[]>>(legacy, keys.likelist),
      options.migrateDetails?.(legacy),
    ]);
    check();
    current = {
      ...details,
      profile: profiles?.[options.key],
      playlists: playlists?.[options.key],
      likes: likes?.[options.key],
    };
    const migrate = storage.set(accountKey, current);
    pending = migrate.catch(() => {});
    await migrate;
    check();
  }
  let state = current;
  return {
    ...options,
    id: ctx.pluginId,
    snapshot: () => state,
    update(change) {
      const result = pending.then(async () => {
        check();
        const next = change(state);
        if (next === state) return;
        await storage.set(accountKey, next);
        state = next;
      });
      pending = result.catch(() => {});
      return result;
    },
  } satisfies CatalogAccount;
}

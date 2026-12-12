// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import type {Track} from '@openrewind/music';
import {createRequestScope} from '../shared/requests';
import {emitter} from '../shared/rewind-ui/events';

export const favoritePolicies = [
  {value: 'source', title: '同步原音源'},
  {value: 'rewind', title: '仅存回听'},
  {value: 'both', title: '同时收藏'},
] as const;

export type FavoritePolicy = (typeof favoritePolicies)[number]['value'];
export type FavoriteTarget = 'rewind' | 'source';

export function defaultFavoriteTargets(
  policy: FavoritePolicy,
  writable: boolean,
): readonly FavoriteTarget[] {
  if (!writable || policy === 'rewind') return ['rewind'];
  return policy === 'both' ? ['rewind', 'source'] : ['source'];
}

export function writableFavorite(ctx: Context, track: Track) {
  const {sourceId} = track.ref;
  const source = ctx.get('sources')?.get(sourceId);
  const account = ctx.get('catalogAccounts')?.get(sourceId);
  const user = account?.snapshot().loginProfile?.userId;
  if (!source?.favorites?.set || !account || user == null) return;
  return {source, account, accountId: String(user), favorites: source.favorites};
}

export async function installFavoritePolicy(ctx: Context) {
  const scope = createRequestScope(ctx);
  let policy = await ctx.storage.get<FavoritePolicy>('favorite-policy', 'rewind');
  if (!favoritePolicies.some(({value}) => value === policy)) throw new Error('默认喜爱位置无效');
  const listeners = new Set<() => void>();
  const writes = new Map<string, Promise<unknown>>();
  let saving = Promise.resolve();
  const publish = () => listeners.forEach((listener) => listener());
  const identity = (track: Track) => JSON.stringify([track.ref.sourceId, track.ref.trackId]);

  function serialize(track: Track, action: () => Promise<void>) {
    const key = identity(track);
    const task = (writes.get(key) ?? Promise.resolve()).catch(() => undefined).then(action);
    writes.set(key, task);
    return task.finally(() => {
      if (writes.get(key) === task) writes.delete(key);
    });
  }

  const service = {
    snapshot: () => policy,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    setPolicy(next: FavoritePolicy) {
      const task = saving.then(async () => {
        scope.check();
        await ctx.storage.set('favorite-policy', next);
        policy = next;
        publish();
      });
      saving = task.catch(() => undefined);
      return task;
    },
    readSource(track: Track, signal: AbortSignal) {
      return scope.run(async (request) => {
        const remote = writableFavorite(ctx, track);
        if (!remote) return undefined;
        return remote.favorites.has(track, {accountId: remote.accountId, signal: request});
      }, signal);
    },
    set(track: Track, target: FavoriteTarget, liked: boolean, signal?: AbortSignal) {
      return serialize(track, () =>
        scope.run(
          (request) => write(track, target, liked, request, writableFavorite(ctx, track)),
          signal,
        ),
      );
    },
    toggle(track: Track, signal?: AbortSignal) {
      return serialize(track, () =>
        scope.run(async (request) => {
          const remote = writableFavorite(ctx, track);
          const targets = defaultFavoriteTargets(policy, !!remote);
          const local = !!ctx.musicLibrary.entry(track.ref)?.liked;
          const source =
            targets.includes('source') && remote
              ? await remote.favorites.has(track, {accountId: remote.accountId, signal: request})
              : false;
          const liked = !targets.every((target) => (target === 'rewind' ? local : source));
          const results = await Promise.allSettled(
            targets.map((target) => write(track, target, liked, request, remote)),
          );
          const failure = results.find((result) => result.status === 'rejected');
          if (failure) throw failure.reason;
        }, signal),
      );
    },
  };

  async function write(
    track: Track,
    target: FavoriteTarget,
    liked: boolean,
    signal: AbortSignal,
    remote: ReturnType<typeof writableFavorite>,
  ) {
    signal.throwIfAborted();
    if (target === 'rewind') {
      await ctx.musicLibrary.setLiked(track, liked);
      return;
    }
    if (
      !remote ||
      ctx.sources.get(remote.source.id) !== remote.source ||
      ctx.catalogAccounts.get(remote.source.id) !== remote.account ||
      String(remote.account.snapshot().loginProfile?.userId) !== remote.accountId
    )
      throw new Error('原音源喜爱不可写');
    await remote.favorites.set!(track, liked, {accountId: remote.accountId, signal});
    signal.throwIfAborted();
    if (String(remote.account.snapshot().loginProfile?.userId) === remote.accountId)
      emitter.emit('FavoriteChanged', {...track.ref, accountId: remote.accountId, liked});
  }

  ctx.effect(() => async () => {
    listeners.clear();
    await Promise.allSettled([saving, ...writes.values()]);
  });
  return service;
}

declare module 'cordis' {
  interface Context {
    favoritePolicy: Awaited<ReturnType<typeof installFavoritePolicy>>;
  }
}

// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useEffect, useRef, useState, useSyncExternalStore} from 'react';
import type {Context} from '@openrewind/core';
import type {Track} from '@openrewind/music';
import {defaultFavoriteTargets, type FavoriteTarget} from '../music-library/favoritePolicy';
import {useOptionalService} from '../shared/rewind-ui/useOptionalService';
import {emitter} from '../shared/rewind-ui/events';
import {errorMessage} from '../shared/rewind-ui/utils/types';

const noop = () => () => {};
export function useFavorite(ctx: Context, track: Track, read: boolean | 'default' = false) {
  const {sourceId, trackId} = track.ref;
  const library = useOptionalService(ctx, 'musicLibrary');
  const service = useOptionalService(ctx, 'favoritePolicy');
  const sources = useOptionalService(ctx, 'sources');
  const accounts = useOptionalService(ctx, 'catalogAccounts');
  const source = useSyncExternalStore(
    (listener) => sources?.subscribe(listener) ?? noop(),
    () => sources?.get(sourceId),
  );
  const account = useSyncExternalStore(
    (listener) => accounts?.subscribe(listener) ?? noop(),
    () => accounts?.get(sourceId),
  );
  const userId = useSyncExternalStore(
    (listener) => account?.subscribe(listener) ?? noop(),
    () => account?.snapshot().loginProfile?.userId,
  );
  const policy = useSyncExternalStore(
    service?.subscribe ?? noop,
    () => service?.snapshot() ?? 'rewind',
  );
  const local = useSyncExternalStore(
    library?.subscribe ?? noop,
    () => !!library?.entry(track.ref)?.liked,
  );
  const writable = !!source?.favorites?.set && userId != null;
  const readSource = read === 'default' ? policy !== 'rewind' : read;
  const key = JSON.stringify([sourceId, trackId, userId]);
  const [remote, setRemote] = useState<{key: string; liked?: boolean; error?: string}>();
  const [failure, setFailure] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const operation = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const latest = useRef(track);
  latest.current = track;
  useEffect(() => {
    if (!writable || !service || !readSource) return;
    const request = new AbortController();
    const change = emitter.addListener('FavoriteChanged', (update) => {
      if (
        update.sourceId === sourceId &&
        update.trackId === trackId &&
        update.accountId === String(userId)
      ) {
        request.abort();
        setRemote({key, liked: update.liked});
      }
    });
    void service.readSource(latest.current, request.signal).then(
      (liked) => {
        if (!request.signal.aborted) setRemote({key, liked});
      },
      (error) => {
        if (!request.signal.aborted) setRemote({key, error: errorMessage(error)});
      },
    );
    return () => {
      request.abort();
      change.remove();
    };
  }, [attempt, key, readSource, service, source, sourceId, trackId, userId, writable]);
  useEffect(() => () => operation.current?.abort(), [key, service]);
  if (!service || !library) return;

  const sourceState = writable && remote?.key === key ? remote : undefined;
  const targets = defaultFavoriteTargets(policy, writable);
  const liked = targets.every((target) => (target === 'rewind' ? local : sourceState?.liked));
  async function update(action: (signal: AbortSignal) => Promise<void>) {
    if (operation.current) return;
    const controller = new AbortController();
    operation.current = controller;
    setBusy(true);
    setFailure(undefined);
    try {
      await action(controller.signal);
    } catch (error) {
      if (!controller.signal.aborted) {
        const message = errorMessage(error);
        setFailure(message);
        return message;
      }
    } finally {
      operation.current = null;
      setBusy(false);
    }
  }
  return {
    title: liked ? '取消喜爱' : '喜爱',
    icon: liked ? 'heart' : 'heart-outline',
    liked,
    busy,
    local,
    sourceName: source?.name,
    writable,
    loginPage: source?.favorites?.set && account && userId == null ? account.page : undefined,
    remote: sourceState?.liked,
    failure: failure ?? sourceState?.error,
    retry: () => {
      setFailure(undefined);
      setAttempt((value) => value + 1);
    },
    run: () => update((signal) => service.toggle(track, signal)),
    set: (target: FavoriteTarget, value: boolean) =>
      update((signal) => service.set(track, target, value, signal)),
  };
}

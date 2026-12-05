// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useEffect, useRef, useState, useSyncExternalStore} from 'react';
import type {Context} from '@openrewind/core';
import type {MusicAccount, MusicSource, Track} from '@openrewind/music';
import {emitter} from '../shared/rewind-ui/events';
import {readSettings} from '../shared/rewind-ui/settings/preferences';
import ActionRow from '../shared/rewind-ui/modals/ActionRow';
import ControlIcon from '../rewind-player/player/ControlIcon';
import {useOptionalService} from '../shared/rewind-ui/useOptionalService';
import {offerPlatformPage} from '../shared/catalog-ui/platformPage';
import {sourceIds} from '../shared/catalog-ui/services/sourceIds';

const noEvents = () => () => {};
interface Props {
  ctx: Context;
  track: Track;
  player?: boolean;
  onNavigate?(): void;
}

export default function FavoriteControl({ctx, track, player}: Props) {
  return (
    <LocalFavorite
      key={JSON.stringify([track.ref.sourceId, track.ref.trackId])}
      ctx={ctx}
      track={track}
      player={player}
    />
  );
}

function LocalFavorite({ctx, track, player}: Props) {
  const library = useOptionalService(ctx, 'musicLibrary');
  const liked = useSyncExternalStore(
    library?.subscribe ?? noEvents,
    () => !!library?.entry(track.ref)?.liked,
  );
  const busy = useRef(false);
  const [saving, setSaving] = useState(false);
  if (!library) return null;
  const toggle = async () => {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    try {
      const {addFavoritesToLibrary} = await readSettings();
      await library.setLiked(track, !liked, addFavoritesToLibrary.on);
    } catch (error) {
      ctx.rewindUi.reportError(error);
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };
  const label = liked ? '取消回听收藏' : '收藏到回听';
  const icon = liked ? 'heart' : 'heart-outline';
  return player ? (
    <ControlIcon
      name={icon}
      color="#fff"
      accessibilityLabel={label}
      selected={liked}
      busy={saving}
      onPress={() => void toggle()}
      size={23}
    />
  ) : (
    <ActionRow icon={icon} title={label} disabled={saving} onPress={() => void toggle()} />
  );
}

export function PlatformFavoriteControl({ctx, track, onNavigate}: Omit<Props, 'player'>) {
  const id = track.ref.sourceId;
  const source = useSyncExternalStore(
    (listener) => ctx.sources.subscribe(listener),
    () => ctx.sources.get(id),
  );
  const accounts = ctx.get('catalogAccounts');
  const account = useSyncExternalStore(
    (listener) => accounts?.subscribe(listener) ?? noEvents(),
    () => accounts?.get(id),
  );
  const userId = useSyncExternalStore(
    (listener) => account?.subscribe(listener) ?? noEvents(),
    () => account?.snapshot().loginProfile?.userId,
  );
  if (!source?.favorites?.set || !account) return null;
  return (
    <PlatformFavorite
      key={JSON.stringify([id, track.ref.trackId, userId])}
      ctx={ctx}
      track={track}
      onNavigate={onNavigate}
      source={source}
      account={account}
      userId={userId == null ? undefined : String(userId)}
    />
  );
}

function PlatformFavorite({
  ctx,
  track,
  onNavigate,
  source,
  account,
  userId,
}: Props & {
  source: MusicSource;
  account?: MusicAccount;
  userId?: string;
}) {
  const favorites = source.favorites!;
  const [remote, setRemote] = useState<boolean>();
  const [error, setError] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const writing = useRef<AbortController | null>(null);
  const trackId = track.ref.trackId;
  useEffect(() => {
    if (!userId) return;
    const request = new AbortController();
    setRemote(undefined);
    setError(undefined);
    void favorites.has(track, {accountId: userId, signal: request.signal}).then(
      (value) => {
        if (!request.signal.aborted) setRemote(value);
      },
      (cause: unknown) => {
        if (!request.signal.aborted)
          setError(cause instanceof Error ? cause.message : String(cause));
      },
    );
    const subscription = emitter.addListener('FavoriteChanged', (event) => {
      if (event.sourceId === source.id && event.accountId === userId && event.trackId === trackId) {
        request.abort();
        setError(undefined);
        setRemote(event.liked);
      }
    });
    return () => {
      request.abort();
      subscription.remove();
    };
  }, [favorites, userId, source, track, trackId, attempt]);
  useEffect(() => () => writing.current?.abort(), [source, account]);
  const liked = remote;
  const pending = saving || (!!userId && liked === undefined && !error);
  const toggle = async () => {
    if (writing.current || pending) return;
    if (!userId) {
      if (account) {
        onNavigate?.();
        ctx.ui.navigate(account.page);
      }
      return;
    }
    if (error) {
      setAttempt((v) => v + 1);
      return;
    }
    if (liked === undefined) return;
    const request = new AbortController();
    writing.current = request;
    setSaving(true);
    try {
      const options = {accountId: userId, signal: request.signal};
      try {
        await favorites.set!(track, !liked, options);
      } catch (error) {
        const api =
          source.id === sourceIds.qqMusic
            ? 'qqMusic'
            : source.id === sourceIds.netEase
              ? 'netEase'
              : undefined;
        if (!api || request.signal.aborted) throw error;
        if (!(await offerPlatformPage(api, 'song', trackId, error, request.signal))) return;
        if ((await favorites.has(track, options)) === liked) return;
      }
      request.signal.throwIfAborted();
      if (String(account?.snapshot().loginProfile?.userId) !== userId) return;
      emitter.emit('FavoriteChanged', {
        sourceId: source.id,
        trackId,
        accountId: userId,
        liked: !liked,
      });
    } catch (cause) {
      if (!request.signal.aborted) {
        ctx.rewindUi.reportError(cause);
        setAttempt((v) => v + 1);
      }
    } finally {
      if (!request.signal.aborted) setSaving(false);
      writing.current = null;
    }
  };
  const label = error
    ? '重试读取' + source.name + '喜爱状态'
    : !userId
      ? '登录' + source.name
      : pending
        ? '正在更新喜爱状态'
        : (liked ? '取消' : '加入') + source.name + '喜爱';
  return (
    <ActionRow
      icon={error ? 'reload' : liked ? 'heart' : 'heart-outline'}
      title={label}
      value={error}
      disabled={pending}
      onPress={() => void toggle()}
    />
  );
}

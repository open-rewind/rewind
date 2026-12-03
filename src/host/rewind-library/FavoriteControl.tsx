// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useEffect, useRef, useState, useSyncExternalStore} from 'react';
import type {Context} from '@openrewind/core';
import type {MusicAccount, MusicSource, Track} from '@openrewind/music';
import {emitter} from '../shared/rewind-ui/events';
import {readSettings} from '../shared/rewind-ui/settings/preferences';
import ActionRow from '../shared/rewind-ui/modals/ActionRow';
import ControlIcon from '../rewind-player/player/ControlIcon';
import type {MusicLibrary} from '../music-library';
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

export default function FavoriteControl(props: Props) {
  const {ctx, track} = props;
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
  const library = useOptionalService(ctx, 'musicLibrary');
  if (!source || !library) return null;
  return (
    <BoundFavorite
      key={JSON.stringify([id, track.ref.trackId, userId])}
      {...props}
      library={library}
      source={source}
      account={account}
      userId={userId == null ? undefined : String(userId)}
    />
  );
}

function BoundFavorite({
  ctx,
  track,
  player,
  onNavigate,
  source,
  account,
  userId,
  library,
}: Props & {
  source: MusicSource;
  account?: MusicAccount;
  userId?: string;
  library: MusicLibrary;
}) {
  const favorites = source.favorites?.set ? source.favorites : undefined;
  const local = useSyncExternalStore(library.subscribe, () => !!library.entry(track.ref)?.liked);
  const [remote, setRemote] = useState<boolean>();
  const [error, setError] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const writing = useRef<AbortController | null>(null);
  const trackId = track.ref.trackId;
  useEffect(() => {
    if (!favorites || !userId) return;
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
  const liked = favorites ? remote : local;
  const pending = saving || (!!favorites && !!userId && liked === undefined && !error);
  const toggle = async () => {
    if (writing.current || pending) return;
    if (favorites && !userId) {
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
      const {addFavoritesToLibrary} = await readSettings();
      request.signal.throwIfAborted();
      if (favorites?.set && userId) {
        const options = {accountId: userId, signal: request.signal};
        try {
          await favorites.set(track, !liked, options);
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
        if (!liked && addFavoritesToLibrary.on) {
          try {
            await library.setAdded(track, true);
          } catch (cause) {
            throw new Error('已加入平台喜爱，加入资料库失败：' + String(cause), {cause});
          }
        }
      } else {
        await library.setLiked(track, !liked, addFavoritesToLibrary.on);
      }
    } catch (cause) {
      if (!request.signal.aborted) {
        ctx.rewindUi.reportError(cause);
        if (favorites) setAttempt((v) => v + 1);
      }
    } finally {
      if (!request.signal.aborted) setSaving(false);
      writing.current = null;
    }
  };
  if (favorites && !account) return null;
  const label = error
    ? '重试读取喜爱状态'
    : favorites && !userId
      ? '登录' + source.name
      : pending
        ? '正在更新喜爱状态'
        : (liked ? '取消' : '加入') + (favorites ? source.name + '喜爱' : '本机喜爱');
  return player ? (
    <ControlIcon
      name={error ? 'reload' : liked ? 'heart' : 'heart-outline'}
      color="#fff"
      accessibilityLabel={label}
      busy={pending}
      onPress={() => void toggle()}
      size={23}
    />
  ) : (
    <ActionRow title={label} value={error} onPress={() => void toggle()} />
  );
}

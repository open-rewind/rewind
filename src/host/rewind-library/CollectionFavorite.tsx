// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useEffect, useRef, useState, useSyncExternalStore} from 'react';
import {Pressable, StyleSheet, Switch, Text, View} from 'react-native';
import type {Context} from '@openrewind/core';
import {FloatingSheet} from '@openrewind/core/ui';
import type {MusicSource} from '@openrewind/music';
import type {LibraryCollection} from '../music-library/collections';
import {useOptionalService} from '../shared/rewind-ui/useOptionalService';
import Icon from '../shared/rewind-ui/components/Icon';
import {useDisplayColors} from '../shared/rewind-ui/theme/useDisplayColors';
import {defaultFavoriteTargets, type FavoriteTarget} from '../music-library/favoritePolicy';
import {emitter} from '../shared/rewind-ui/events';
import {errorMessage} from '../shared/rewind-ui/utils/types';

const noEvents = () => () => {};

export default function CollectionFavorite({
  ctx,
  item,
  source,
}: {
  ctx: Context;
  item: LibraryCollection;
  source?: MusicSource;
}) {
  const library = useOptionalService(ctx, 'libraryCollections');
  const policy = useOptionalService(ctx, 'favoritePolicy');
  const selection = useSyncExternalStore(
    policy?.subscribe ?? noEvents,
    () => policy?.snapshot() ?? 'source',
  );
  const accounts = useOptionalService(ctx, 'catalogAccounts');
  const account = useSyncExternalStore(
    (listener) => {
      const stop = accounts?.subscribe(listener);
      return () => void stop?.();
    },
    () => accounts?.get(item.sourceId),
  );
  const user = useSyncExternalStore(
    (listener) => account?.subscribe(listener) ?? noEvents(),
    () => account?.snapshot().loginProfile?.userId,
  );
  const saved = useSyncExternalStore(library?.subscribe ?? noEvents, () =>
    library?.has(item.kind, item),
  );
  const remote =
    item.kind === 'album'
      ? source?.albumDetails?.favorite
      : item.kind === 'artist'
        ? source?.artistDetails?.favorite
        : source?.playlists?.favorite;
  const pending = useRef(false);
  const request = useRef<AbortController>(undefined);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string>();
  const [online, setOnline] = useState<boolean | null>();
  const [revision, refresh] = useState(0);
  const colors = useDisplayColors();
  useEffect(() => {
    const controller = new AbortController();
    request.current = controller;
    const {signal} = controller;
    setOnline(undefined);
    setError(undefined);
    if (user != null && remote) {
      void remote.has(item.id, signal).then(
        (value) => {
          if (!signal.aborted) setOnline(value);
        },
        (reason: unknown) => {
          if (!signal.aborted) setError(errorMessage(reason));
        },
      );
    }
    return () => controller.abort();
  }, [account, user, remote, item.id, revision]);
  if (!library) return null;
  const writable = !!remote && user != null && online !== null;
  const targets = defaultFavoriteTargets(selection, writable);
  const selected = targets.every((target) => (target === 'source' ? online === true : !!saved));
  const waiting = writable && online === undefined && !error;
  const toggle = async (locations: readonly FavoriteTarget[], liked: boolean) => {
    const signal = request.current?.signal;
    if (pending.current || !signal || signal.aborted) return;
    if (locations.includes('source') && (waiting || error)) {
      setOpen(true);
      return;
    }
    pending.current = true;
    setBusy(true);
    const results = await Promise.allSettled(
      locations.map(async (target) => {
        if (target === 'rewind') {
          await library.set(item, liked);
          return;
        }
        if (!remote || account?.snapshot().loginProfile?.userId !== user || user == null)
          throw new Error('原音源收藏不可写');
        await remote.set(item.id, liked, signal);
        signal.throwIfAborted();
        if (account?.snapshot().loginProfile?.userId !== user) return;
        setOnline(liked);
        if (item.kind === 'album')
          emitter.emit('AlbumCollectionChanged', {
            sourceId: item.sourceId,
            accountId: String(user),
            albumId: item.id,
            liked,
          });
        else if (item.kind === 'artist') emitter.emit('ArtistCollectionChanged', item.sourceId);
        else emitter.emit('SourcePlaylistChanged', {sourceId: item.sourceId, playlistId: item.id});
      }),
    );
    pending.current = false;
    setBusy(false);
    const failure = results.find((result) => result.status === 'rejected');
    if (failure && !signal.aborted) {
      setError(errorMessage(failure.reason));
      setOpen(true);
    }
  };

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={selected ? '取消收藏' : '收藏'}
        accessibilityHint="长按选择收藏位置"
        accessibilityState={{selected, busy, disabled: busy}}
        disabled={busy}
        hitSlop={4}
        onPress={() => void toggle(targets, !selected)}
        onLongPress={() => setOpen(true)}
        style={({pressed}) => [
          styles.button,
          {backgroundColor: colors.bar},
          pressed && {opacity: 0.7},
        ]}
      >
        <Icon
          name={selected ? 'heart' : 'heart-outline'}
          color={selected ? colors.accent : colors.text}
          size={22}
        />
      </Pressable>
      {open && (
        <FloatingSheet open close={() => setOpen(false)}>
          <View style={styles.options}>
            <Text accessibilityRole="header" style={[styles.title, {color: colors.text}]}>
              收藏位置
            </Text>
            <View style={styles.row}>
              <Text style={{color: colors.text}}>回听收藏</Text>
              <Switch
                accessibilityLabel="回听收藏"
                value={!!saved}
                disabled={busy}
                trackColor={{true: colors.accent, false: colors.border}}
                onValueChange={(value) => void toggle(['rewind'], value)}
              />
            </View>
            <View style={styles.row}>
              <Text style={{color: writable ? colors.text : colors.secondaryText}}>
                {source?.name ?? '原音源'}收藏
              </Text>
              <Switch
                accessibilityLabel="原音源收藏"
                value={online === true}
                trackColor={{true: colors.accent, false: colors.border}}
                disabled={!writable || waiting || busy || !!error}
                onValueChange={(value) => void toggle(['source'], value)}
              />
            </View>
            {error && (
              <>
                <Text accessibilityRole="alert" style={{color: colors.danger}}>
                  {error}
                </Text>
                <Pressable style={styles.row} onPress={() => refresh((value) => value + 1)}>
                  <Text style={{color: colors.accent}}>重新读取收藏状态</Text>
                </Pressable>
              </>
            )}
          </View>
        </FloatingSheet>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  options: {paddingHorizontal: 20, paddingBottom: 20, gap: 6},
  title: {fontSize: 22, fontWeight: '700'},
  row: {minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'},
});

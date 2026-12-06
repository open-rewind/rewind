// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useEffect, useRef, useState, useSyncExternalStore} from 'react';
import {ActivityIndicator, Pressable, StyleSheet, View} from 'react-native';
import type {MusicAccount, SourceCollectionFavorite} from '@openrewind/music';
import {getContext} from '../../rewind-ui/runtime';
import {useOptionalService} from '../../rewind-ui/useOptionalService';
import {Icon, TextButton} from '../../rewind-ui/components';
import Text from '../../rewind-ui/components/Text';
import {emitter} from '../../rewind-ui/events';
import type {displayColors} from '../../rewind-ui/theme/artworkColors';
import {errorMessage} from '../../rewind-ui/utils/types';
import locales from '../../rewind-ui/locales';

const noEvents = () => () => {};

interface Props {
  sourceId: string;
  sourceName: string;
  id: string;
  favorite: SourceCollectionFavorite;
  colors: ReturnType<typeof displayColors>;
}

export default function AlbumFavorite(props: Props) {
  const ctx = getContext();
  const accounts = useOptionalService(ctx, 'catalogAccounts');
  const account = useSyncExternalStore(
    (notify) => accounts?.subscribe(notify) ?? noEvents(),
    () => accounts?.get(props.sourceId),
  );
  const userId = useSyncExternalStore(
    (notify) => account?.subscribe(notify) ?? noEvents(),
    () => account?.snapshot().loginProfile?.userId,
  );
  if (!account) return null;
  return (
    <AccountFavorite
      key={JSON.stringify([props.sourceId, props.id, userId])}
      {...props}
      account={account}
      userId={userId}
    />
  );
}

function AccountFavorite({
  sourceId,
  sourceName,
  id,
  favorite,
  colors,
  account,
  userId,
}: Props & {account: MusicAccount; userId?: string | number}) {
  const ctx = getContext();
  const [liked, setLiked] = useState<boolean | null>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const request = useRef<AbortController>(undefined);
  const writing = useRef(false);
  const signedOut = userId == null || liked === null;
  const loading = !signedOut && liked === undefined && !error;
  const waiting = loading || busy;
  const label = (
    signedOut ? locales.ALBUM_SAVE_LOGIN : liked ? locales.ALBUM_UNSAVE_FROM : locales.ALBUM_SAVE_TO
  ).replace('{source}', sourceName);

  useEffect(() => {
    setLiked(undefined);
    setError(undefined);
    setBusy(false);
    writing.current = false;
    if (userId == null) return;
    const controller = new AbortController();
    request.current = controller;
    const {signal} = controller;
    let changed = false;
    const subscription = emitter.addListener('AlbumCollectionChanged', (event) => {
      if (
        event.sourceId === sourceId &&
        event.accountId === String(userId) &&
        event.albumId === id
      ) {
        changed = true;
        setLiked(event.liked);
        setError(undefined);
      }
    });
    void favorite.has(id, signal).then(
      (value) => {
        if (!signal.aborted && !changed) setLiked(value);
      },
      (cause: unknown) => {
        if (!signal.aborted && !changed) setError(errorMessage(cause));
      },
    );
    return () => {
      controller.abort();
      subscription.remove();
      request.current = undefined;
    };
  }, [account, attempt, favorite, id, sourceId, userId]);

  async function toggle() {
    if (signedOut) {
      ctx.ui.navigate(account.page);
      return;
    }
    const signal = request.current?.signal;
    if (
      !signal ||
      signal.aborted ||
      liked === undefined ||
      writing.current ||
      error ||
      account.snapshot().loginProfile?.userId !== userId
    )
      return;
    writing.current = true;
    setBusy(true);
    try {
      await favorite.set(id, !liked, signal);
      if (signal.aborted || account.snapshot().loginProfile?.userId !== userId) return;
      emitter.emit('AlbumCollectionChanged', {
        sourceId,
        accountId: String(userId),
        albumId: id,
        liked: !liked,
      });
    } catch (cause) {
      if (!signal.aborted) setError(errorMessage(cause));
    } finally {
      if (!signal.aborted) {
        writing.current = false;
        setBusy(false);
      }
    }
  }

  return (
    <View style={styles.root}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{selected: liked === true, busy: waiting, disabled: waiting || !!error}}
        disabled={waiting || !!error}
        onPress={() => void toggle()}
        style={({pressed}) => [
          styles.button,
          {backgroundColor: colors.bar},
          pressed && styles.pressed,
        ]}
      >
        {waiting ? (
          <ActivityIndicator color={colors.accent} />
        ) : (
          <Icon
            name={liked ? 'heart' : 'heart-outline'}
            size={21}
            color={liked ? colors.accent : colors.text}
          />
        )}
        <Text style={{color: colors.text}}>{liked ? locales.ALBUM_SAVED : locales.SAVE_ALBUM}</Text>
      </Pressable>
      {error && (
        <View style={styles.error}>
          <Text accessibilityRole="alert" style={{color: colors.danger, textAlign: 'center'}}>
            {error}
          </Text>
          <TextButton
            text={locales.RETRY_ACCOUNT}
            onPress={() => setAttempt((value) => value + 1)}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {alignItems: 'center', flexShrink: 1},
  button: {
    minHeight: 48,
    minWidth: 48,
    borderRadius: 24,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  pressed: {opacity: 0.72},
  error: {alignItems: 'center', paddingTop: 4},
});

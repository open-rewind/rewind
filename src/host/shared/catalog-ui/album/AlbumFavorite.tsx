// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useEffect, useSyncExternalStore, type ReactNode} from 'react';
import {ActivityIndicator, Pressable, StyleSheet, View} from 'react-native';
import type {MusicSource} from '@openrewind/music';
import {getContext} from '../../rewind-ui/runtime';
import {useOptionalService} from '../../rewind-ui/useOptionalService';
import {Icon, TextButton} from '../../rewind-ui/components';
import Text from '../../rewind-ui/components/Text';
import type {displayColors} from '../../rewind-ui/theme/artworkColors';
import locales from '../../rewind-ui/locales';
import {albumFavoritesFor} from './albumFavoriteState';

const noEvents = () => () => {};

export default function AlbumFavorite({
  source,
  id,
  colors,
  renderActions,
}: {
  source: MusicSource;
  id: string;
  colors: ReturnType<typeof displayColors>;
  renderActions(button: ReactNode): ReactNode;
}) {
  const ctx = getContext();
  const accounts = useOptionalService(ctx, 'catalogAccounts');
  const account = useSyncExternalStore(
    (notify) => accounts?.subscribe(notify) ?? noEvents(),
    () => accounts?.get(source.id),
  );
  const session = useSyncExternalStore(
    (notify) => account?.subscribe(notify) ?? noEvents(),
    () => account && albumFavoritesFor(source, account),
  );
  const state = useSyncExternalStore(session?.subscribe ?? noEvents, () => session?.snapshot(id));
  useEffect(() => {
    void session?.read(id);
  }, [session, id]);

  if (!account) return renderActions(null);
  const {liked, busy, error} = state ?? {};
  const signedOut = !session || liked === null;
  const loading = busy === 'read' || (!signedOut && liked === undefined && !error);
  const waiting = loading || busy === 'write';
  const disabled = waiting || !!error;
  const label = (
    signedOut ? locales.ALBUM_SAVE_LOGIN : liked ? locales.ALBUM_UNSAVE_FROM : locales.ALBUM_SAVE_TO
  ).replace('{source}', source.name);

  return (
    <>
      {renderActions(
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityState={{selected: liked === true, busy: waiting, disabled}}
          disabled={disabled}
          onPress={() => {
            if (signedOut) ctx.ui.navigate(account.page);
            else void session.toggle(id);
          }}
          style={({pressed}) => [
            styles.button,
            {backgroundColor: colors.bar},
            (pressed || busy === 'write') && styles.pressed,
          ]}
        >
          {loading ? (
            <ActivityIndicator color={colors.accent} />
          ) : (
            <Icon
              name={liked ? 'heart' : 'heart-outline'}
              size={22}
              color={liked ? colors.accent : colors.text}
            />
          )}
        </Pressable>,
      )}
      {error && (
        <View style={styles.error}>
          <Text accessibilityRole="alert" style={{color: colors.danger, textAlign: 'center'}}>
            {error}
          </Text>
          <TextButton text={locales.RETRY_ACCOUNT} onPress={() => void session?.read(id, true)} />
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {opacity: 0.72},
  error: {alignItems: 'center', gap: 4},
});

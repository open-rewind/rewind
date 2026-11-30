// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useCallback, useState, useSyncExternalStore} from 'react';
import {Pressable, ScrollView, StyleSheet, View} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import type {PluginViewProps} from '@openrewind/core';
import type {Track} from '@openrewind/music';
import {Icon} from '../shared/rewind-ui/components';
import Text from '../shared/rewind-ui/components/Text';
import {palette} from '../shared/rewind-ui/theme/constants';
import locales from '../shared/rewind-ui/locales';
import ArtworkShelf, {ShelfHeading, ShelfTile} from './ArtworkShelf';
import {FavoritePreview} from './Favs';

const emptyHistory = [] as const;

export default function LibraryHome({ctx}: PluginViewProps) {
  const [added, setAdded] = useState<readonly Track[]>([]);
  const [mediaError, setMediaError] = useState<string>();
  useSyncExternalStore(
    (listener) => ctx.ui.subscribe(listener),
    () => ctx.ui.getRevision(),
  );
  const history = useSyncExternalStore(
    (listener) =>
      ctx.on('internal/service', (name) => {
        if (name === 'history') listener();
      }),
    () => ctx.get('history'),
  );
  const local = useSyncExternalStore(
    (listener) =>
      ctx.on('internal/service', (name) => {
        if (name === 'localMedia') listener();
      }),
    () => ctx.get('localMedia'),
  );
  const accounts = useSyncExternalStore(
    (listener) => {
      const stop = ctx.catalogAccounts.subscribe(listener);
      return () => {
        void stop();
      };
    },
    () => ctx.catalogAccounts.list(),
  );
  const recent = useSyncExternalStore(
    (listener) => {
      const stop = history?.subscribe(listener);
      return () => {
        void stop?.();
      };
    },
    () => history?.snapshot() ?? emptyHistory,
  );
  useFocusEffect(
    useCallback(() => {
      const request = new AbortController();
      setMediaError(undefined);
      if (!local?.recent) setAdded([]);
      else
        void local
          .recent({signal: request.signal})
          .then((tracks) => {
            if (!request.signal.aborted) setAdded(tracks);
          })
          .catch((error: unknown) => {
            if (!request.signal.aborted) {
              setAdded([]);
              setMediaError(error instanceof Error ? error.message : String(error));
            }
          });
      return () => request.abort();
    }, [local]),
  );
  const navigate = ctx.rewindUi.navigate;
  const navigation = {navigate, goBack: () => void ctx.ui.back()};
  const localPage = ctx.ui.pages('source').some(({id}) => id === 'LocalMusic');
  const favoriteAccount =
    accounts.find((account) => account.snapshot().loginProfile) ?? accounts[0];
  const trackShelf = (tracks: readonly Track[]) => (
    <ArtworkShelf>
      {tracks.map((track) => (
        <ShelfTile
          key={JSON.stringify(track.ref)}
          title={track.title}
          artwork={track.artwork}
          subtitle={track.artists.filter((artist) => artist !== '<unknown>').join(' / ')}
          onPress={() => {
            ctx.queue.replace(tracks, tracks.indexOf(track));
            void ctx.playback.play().catch(ctx.rewindUi.reportError);
          }}
        />
      ))}
    </ArtworkShelf>
  );
  return (
    <ScrollView contentContainerStyle={styles.library}>
      <View style={styles.categories}>
        <LibraryLink
          title={locales.HOT_PLAYLISTS}
          icon="playlist-music"
          onPress={() => navigate('LibraryPlaylists')}
        />
        <LibraryLink
          title={locales.FAVORITE_ALBUMS}
          icon="album"
          onPress={() => navigate('LibraryAlbums', {source: favoriteAccount?.key})}
        />
        {localPage && (
          <LibraryLink
            title={locales.LOCAL_MUSIC}
            icon="music-note"
            onPress={() => navigate('LocalMusic')}
          />
        )}
        {history && (
          <LibraryLink
            title={locales.RECENT_PLAY}
            icon="history"
            onPress={() => navigate('MusicHistory')}
          />
        )}
      </View>
      {local && added.length > 0 && (
        <View style={styles.section}>
          <ShelfHeading title={locales.RECENTLY_ADDED} onPress={() => navigate('LocalMusic')} />
          {trackShelf(added)}
        </View>
      )}
      {!!mediaError && (
        <Text style={styles.status} selectable>
          {mediaError}
        </Text>
      )}
      {recent.length > 0 && (
        <View style={styles.section}>
          <ShelfHeading title={locales.RECENT_PLAY} onPress={() => navigate('MusicHistory')} />
          {trackShelf(recent.slice(0, 8).map(({track}) => track))}
        </View>
      )}
      {favoriteAccount && <FavoritePreview source={favoriteAccount.key} navigation={navigation} />}
    </ScrollView>
  );
}

function LibraryLink({title, icon, onPress}: {title: string; icon: string; onPress(): void}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({pressed}) => [styles.link, pressed && styles.pressed]}
    >
      <Icon name={icon} size={22} color={palette.accent} />
      <Text style={styles.label}>{title}</Text>
      <Icon name="chevron-right" size={18} color={palette.secondaryText} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  library: {paddingBottom: 20, gap: 24},
  categories: {paddingHorizontal: 20},
  link: {
    minHeight: 52,
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: palette.border,
  },
  label: {flex: 1, color: palette.text, fontSize: 16},
  section: {gap: 4},
  status: {paddingHorizontal: 20, color: palette.secondaryText},
  pressed: {opacity: 0.7},
});

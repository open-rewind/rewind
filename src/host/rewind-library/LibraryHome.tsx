// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useMemo, useRef, useSyncExternalStore} from 'react';
import {useScrollToTop} from '@react-navigation/native';
import {Pressable, ScrollView, StyleSheet, View, useWindowDimensions} from 'react-native';
import type {PluginViewProps} from '@openrewind/core';
import {Icon} from '../shared/rewind-ui/components';
import Text from '../shared/rewind-ui/components/Text';
import {palette} from '../shared/rewind-ui/theme/constants';
import {ShelfHeading, ShelfTile} from './ArtworkShelf';
import {categoryLabels, type LibraryCategory} from './LibrarySongs';
import locales from '../shared/rewind-ui/locales';

export default function LibraryHome({ctx}: PluginViewProps) {
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  useScrollToTop(scroll);
  const {width, fontScale} = useWindowDimensions();
  const tileWidth = width < 320 || fontScale >= 1.4 ? '100%' : width >= 620 ? '31%' : '48%';
  const entries = useSyncExternalStore(ctx.musicLibrary.subscribe, ctx.musicLibrary.snapshot);
  const recent = useMemo(
    () =>
      entries
        .filter((entry) => entry.addedAt !== undefined)
        .sort((a, b) => b.addedAt! - a.addedAt!)
        .slice(0, 8)
        .map(({track}) => track),
    [entries],
  );
  useSyncExternalStore(
    (listener) => ctx.ui.subscribe(listener),
    () => ctx.ui.getRevision(),
  );
  const navigate = ctx.rewindUi.navigate;
  const link = (title: string, icon: string, press: () => void) => (
    <Pressable
      key={title}
      accessibilityRole="button"
      onPress={press}
      style={({pressed}) => [styles.row, pressed && styles.pressed]}
    >
      <Icon name={icon} size={22} color={palette.text} />
      <Text style={styles.label}>{title}</Text>
      <Icon name="chevron-right" size={18} color={palette.secondaryText} />
    </Pressable>
  );
  const icons: Record<LibraryCategory, string> = {
    artists: 'account-music',
    albums: 'album',
    songs: 'music-note',
    downloads: 'arrow-down',
    liked: 'star-outline',
  };
  return (
    <ScrollView ref={scroll} contentContainerStyle={styles.page}>
      <View style={styles.group}>
        {link(locales.LIBRARY_PLAYLISTS, 'playlist-music', () => navigate('LibraryPlaylists'))}
        {(Object.keys(categoryLabels) as LibraryCategory[]).map((category) =>
          link(categoryLabels[category], icons[category], () =>
            navigate('LibrarySongs', {category}),
          ),
        )}
        {ctx.ui.pages().some(({id}) => id === 'LocalMusic') &&
          link(locales.DEVICE_MUSIC, 'headphones', () => navigate('LocalMusic'))}
      </View>
      {recent.length > 0 && (
        <View>
          <ShelfHeading
            title={locales.RECENTLY_ADDED}
            onPress={() => navigate('LibrarySongs', {category: 'songs'})}
          />
          <View style={styles.grid}>
            {recent.map((track, index) => (
              <ShelfTile
                key={JSON.stringify(track.ref)}
                width={tileWidth}
                title={track.title}
                artwork={track.artwork}
                subtitle={track.artists.join(' / ')}
                onPress={() => {
                  ctx.queue.replace(recent, index);
                  void ctx.playback.play().catch(ctx.rewindUi.reportError);
                }}
              />
            ))}
          </View>
        </View>
      )}
    </ScrollView>
  );
}
const styles = StyleSheet.create({
  page: {paddingBottom: 24, gap: 24},
  group: {paddingHorizontal: 20},
  grid: {
    paddingHorizontal: 20,
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: '3%',
    rowGap: 16,
  },
  row: {
    minHeight: 48,
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
    borderBottomColor: palette.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  label: {flex: 1, fontSize: 17, color: palette.text},
  pressed: {opacity: 0.65},
});

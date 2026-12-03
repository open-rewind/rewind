// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useRef, useSyncExternalStore} from 'react';
import {useScrollToTop} from '@react-navigation/native';
import {Pressable, ScrollView, StyleSheet, View} from 'react-native';
import type {PluginViewProps} from '@openrewind/core';
import {Icon} from '../shared/rewind-ui/components';
import Text from '../shared/rewind-ui/components/Text';
import {palette} from '../shared/rewind-ui/theme/constants';
import {categoryLabels} from './LibrarySongs';
import locales from '../shared/rewind-ui/locales';

export default function LibraryHome({ctx}: PluginViewProps) {
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  useScrollToTop(scroll);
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
  const icons: Record<'artists' | 'albums' | 'liked', string> = {
    artists: 'account-music',
    albums: 'album',
    liked: 'star-outline',
  };
  return (
    <ScrollView ref={scroll} contentContainerStyle={styles.page}>
      <View style={styles.group}>
        {link(locales.LIBRARY_PLAYLISTS, 'playlist-music', () => navigate('LibraryPlaylists'))}
        {(Object.keys(icons) as (keyof typeof icons)[]).map((category) =>
          link(categoryLabels[category], icons[category], () =>
            navigate('LibrarySongs', {category}),
          ),
        )}
        {ctx.ui.pages().some(({id}) => id === 'LocalMusic') &&
          link(locales.DEVICE_MUSIC, 'headphones', () => navigate('LocalMusic'))}
      </View>
    </ScrollView>
  );
}
const styles = StyleSheet.create({
  page: {paddingBottom: 24, gap: 24},
  group: {paddingHorizontal: 20},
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

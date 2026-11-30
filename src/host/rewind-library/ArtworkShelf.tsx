// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {ReactNode} from 'react';
import {Pressable, ScrollView, StyleSheet, View} from 'react-native';
import Artwork from '../shared/rewind-ui/components/Artwork';
import Icon from '../shared/rewind-ui/components/Icon';
import Text from '../shared/rewind-ui/components/Text';
import {palette} from '../shared/rewind-ui/theme/constants';

export default function ArtworkShelf({children}: {children: ReactNode}) {
  return (
    <View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.shelf}
      >
        {children}
      </ScrollView>
    </View>
  );
}

export function ShelfTile({
  title,
  subtitle,
  artwork,
  onPress,
}: {
  title: string;
  subtitle?: string;
  artwork?: string;
  onPress(): void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({pressed}) => [styles.tile, pressed && styles.pressed]}
    >
      <Artwork uri={artwork} style={styles.cover} iconSize={36} />
      <Text style={styles.title} numberOfLines={2}>
        {title}
      </Text>
      {!!subtitle && (
        <Text style={styles.subtitle} numberOfLines={1}>
          {subtitle}
        </Text>
      )}
    </Pressable>
  );
}

export function ShelfHeading({title, onPress}: {title: string; onPress(): void}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.heading}>
      <Text style={styles.headingText}>{title}</Text>
      <Icon name="chevron-right" size={20} color={palette.secondaryText} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  shelf: {paddingHorizontal: 20, paddingBottom: 4, gap: 12},
  tile: {width: 144, gap: 4},
  cover: {width: 144, height: 144, borderRadius: 10, marginBottom: 4},
  title: {color: palette.text, fontSize: 15, fontWeight: '600'},
  subtitle: {color: palette.secondaryText, fontSize: 13},
  pressed: {opacity: 0.72},
  heading: {
    minHeight: 48,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 20,
    gap: 3,
  },
  headingText: {color: palette.text, fontSize: 20, fontWeight: '700'},
});

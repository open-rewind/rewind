// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {ReactNode} from 'react';
import {Pressable, StyleSheet, Text} from 'react-native';
import Artwork from '../shared/rewind-ui/components/Artwork';
import {useDisplayColors} from '../shared/rewind-ui/theme/useDisplayColors';

export default function LibraryGridTile({
  title,
  subtitle,
  artwork,
  cover,
  round,
  open,
  onLongPress,
}: {
  title: string;
  subtitle?: string;
  artwork?: string | null;
  cover?: ReactNode;
  round?: boolean;
  open(): void;
  onLongPress?(): void;
}) {
  const colors = useDisplayColors();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={open}
      onLongPress={onLongPress}
      style={({pressed}) => [styles.tile, pressed && {opacity: 0.74}]}
    >
      {cover ?? (
        <Artwork uri={artwork} style={[styles.cover, round && styles.round]} iconSize={30} />
      )}
      <Text numberOfLines={2} style={[styles.title, {color: colors.text}]}>
        {title}
      </Text>
      {!!subtitle && (
        <Text numberOfLines={1} style={{fontSize: 12, color: colors.secondaryText}}>
          {subtitle}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: {width: '50%', paddingHorizontal: 5, paddingBottom: 14, gap: 4},
  cover: {width: '100%', aspectRatio: 1, borderRadius: 12},
  round: {borderRadius: 999},
  title: {fontSize: 15, fontWeight: '600'},
});

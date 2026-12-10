// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {Pressable, StyleSheet, View} from 'react-native';
import type {ReactNode} from 'react';
import Artwork from './Artwork';
import Icon from './Icon';
import Text from './Text';
import {palette} from '../theme/constants';

interface Props {
  title: string;
  subtitle?: string;
  detail?: string;
  trailing?: {label: string; content: ReactNode};
  artwork?: string | null;
  round?: boolean;
  onPress(): void;
  onLongPress?(): void;
  onArtworkPress?(): void;
  artworkLabel?: string;
  onMorePress?(): void;
  moreLabel?: string;
  moreIcon?: string;
  disclosure?: {label: string; expanded: boolean};
}

export default function MediaRow({
  title,
  subtitle,
  detail,
  trailing,
  artwork,
  round,
  onPress,
  onLongPress,
  onArtworkPress,
  artworkLabel,
  onMorePress,
  moreLabel,
  moreIcon = 'dots-vertical',
  disclosure,
}: Props) {
  const cover = <Artwork uri={artwork} style={[styles.cover, round && styles.round]} />;
  return (
    <View style={styles.row}>
      {onArtworkPress && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={artworkLabel}
          onPress={onArtworkPress}
          style={({pressed}) => [styles.artworkButton, pressed && styles.pressed]}
        >
          {cover}
        </Pressable>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[title, subtitle, detail, trailing?.label, disclosure?.label]
          .filter(Boolean)
          .join('，')}
        accessibilityState={disclosure && {expanded: disclosure.expanded}}
        onPress={onPress}
        onLongPress={onLongPress}
        style={({pressed}) => [
          styles.media,
          onArtworkPress && styles.afterArtwork,
          pressed && styles.pressed,
        ]}
      >
        {!onArtworkPress && cover}
        <View style={styles.meta}>
          <Text style={styles.name} numberOfLines={1}>
            {title}
          </Text>
          {!!subtitle && (
            <Text style={styles.subtitle} numberOfLines={1}>
              {subtitle}
            </Text>
          )}
          {!!detail && (
            <Text style={styles.subtitle} numberOfLines={1}>
              {detail}
            </Text>
          )}
        </View>
        {trailing?.content}
        {disclosure && (
          <View style={styles.disclosure} importantForAccessibility="no-hide-descendants">
            <Text numberOfLines={1} style={styles.disclosureLabel}>
              {disclosure.label}
            </Text>
            <Icon
              name="chevron-down"
              size={16}
              color={palette.secondaryText}
              iconStyle={disclosure.expanded ? styles.expanded : undefined}
            />
          </View>
        )}
      </Pressable>
      {onMorePress && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={moreLabel}
          onPress={onMorePress}
          style={({pressed}) => [styles.more, pressed && styles.pressed]}
        >
          <Icon name={moreIcon} size={20} color={palette.secondaryText} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {flexDirection: 'row', alignItems: 'center'},
  media: {
    flex: 1,
    minHeight: 62,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 8,
  },
  cover: {width: 46, height: 46, borderRadius: 8},
  round: {borderRadius: 23},
  artworkButton: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
  },
  afterArtwork: {paddingLeft: 10},
  meta: {flex: 1, gap: 3, paddingVertical: 6},
  name: {fontSize: 16, fontWeight: '600', color: palette.text},
  subtitle: {fontSize: 13, color: palette.secondaryText},
  pressed: {backgroundColor: palette.surface},
  disclosure: {
    maxWidth: '48%',
    minHeight: 28,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 7,
    backgroundColor: palette.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  disclosureLabel: {flexShrink: 1, color: palette.secondaryText, fontSize: 12},
  expanded: {transform: [{rotate: '180deg'}]},
  more: {width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 8},
});

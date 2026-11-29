// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {Pressable, StyleSheet, View} from 'react-native';
import Artwork from './Artwork';
import Icon from './Icon';
import Text from './Text';
import {palette} from '../theme/constants';

interface Props {
  title: string;
  subtitle?: string;
  artwork?: string | null;
  round?: boolean;
  onPress(): void;
  onLongPress?(): void;
  onMorePress?(): void;
  moreLabel?: string;
  expanded?: boolean;
}

export default function MediaRow({
  title,
  subtitle,
  artwork,
  round,
  onPress,
  onLongPress,
  onMorePress,
  moreLabel,
  expanded,
}: Props) {
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={subtitle ? `${title}，${subtitle}` : title}
        accessibilityState={expanded === undefined ? undefined : {expanded}}
        onPress={onPress}
        onLongPress={onLongPress}
        style={({pressed}) => [styles.media, pressed && styles.pressed]}
      >
        <Artwork uri={artwork} style={[styles.cover, round && styles.round]} />
        <View style={styles.meta}>
          <Text style={styles.name} numberOfLines={1}>
            {title}
          </Text>
          {!!subtitle && (
            <Text style={styles.subtitle} numberOfLines={1}>
              {subtitle}
            </Text>
          )}
        </View>
        {expanded !== undefined && (
          <View style={styles.more} importantForAccessibility="no-hide-descendants">
            <Icon
              name="chevron-down"
              size={22}
              color={palette.secondaryText}
              iconStyle={expanded ? styles.expanded : undefined}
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
          <Icon name="dots-vertical" size={20} color={palette.secondaryText} />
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
  cover: {width: 46, height: 46, borderRadius: 7},
  round: {borderRadius: 23},
  meta: {flex: 1, gap: 3, paddingVertical: 6},
  name: {fontSize: 16, fontWeight: '600', color: palette.text},
  subtitle: {fontSize: 13, color: palette.secondaryText},
  pressed: {backgroundColor: palette.surface},
  expanded: {transform: [{rotate: '180deg'}]},
  more: {width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 8},
});

// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {themedStyles, useDisplayColors} from '../shared/rewind-ui/theme/useDisplayColors';
import type {ReactNode} from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
  type DimensionValue,
} from 'react-native';
import Artwork from '../shared/rewind-ui/components/Artwork';
import Icon from '../shared/rewind-ui/components/Icon';
import Text from '../shared/rewind-ui/components/Text';

export default function ArtworkShelf({children}: {children: ReactNode}) {
  const themeColors = useDisplayColors();
  const styles = resolveStyles(themeColors);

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
  featured = false,
  width: tileWidth,
  onPress,
}: {
  title: string;
  subtitle?: string;
  artwork?: string;
  featured?: boolean;
  width?: DimensionValue;
  onPress(): void;
}) {
  const themeColors = useDisplayColors();
  const styles = resolveStyles(themeColors);

  const {width} = useWindowDimensions();
  const size = tileWidth ?? (featured ? Math.min(340, Math.round((width - 40) * 0.7)) : 144);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({pressed}) => [styles.tile, {width: size}, pressed && styles.pressed]}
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
  const themeColors = useDisplayColors();
  const styles = resolveStyles(themeColors);

  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.heading}>
      <Text style={styles.headingText}>{title}</Text>
      <Icon name="chevron-right" size={20} color={themeColors.secondaryText} />
    </Pressable>
  );
}

const resolveStyles = themedStyles((themeColors) =>
  StyleSheet.create({
    shelf: {paddingHorizontal: 20, paddingBottom: 4, gap: 12},
    tile: {gap: 4},
    cover: {width: '100%', aspectRatio: 1, borderRadius: 10, marginBottom: 4},
    title: {color: themeColors.text, fontSize: 15, fontWeight: '600'},
    subtitle: {color: themeColors.secondaryText, fontSize: 13},
    pressed: {opacity: 0.72},
    heading: {
      minHeight: 48,
      alignSelf: 'flex-start',
      flexDirection: 'row',
      alignItems: 'center',
      marginHorizontal: 20,
      gap: 3,
    },
    headingText: {color: themeColors.text, fontSize: 20, fontWeight: '700'},
  }),
);

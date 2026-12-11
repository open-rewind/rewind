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
import LinearGradient from 'react-native-linear-gradient';
import Artwork from '../shared/rewind-ui/components/Artwork';
import Icon from '../shared/rewind-ui/components/Icon';
import Text from '../shared/rewind-ui/components/Text';
import {radius} from '../shared/rewind-ui/theme/tokens';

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
  const size = tileWidth ?? (featured ? Math.min(312, Math.round((width - 40) * 0.78)) : 144);
  if (featured) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[title, subtitle].filter(Boolean).join('，')}
        onPress={onPress}
        style={({pressed}) => [styles.hero, {width: size}, pressed && styles.pressed]}
      >
        <Artwork uri={artwork} style={styles.heroImage} iconSize={40} />
        <LinearGradient
          pointerEvents="none"
          colors={['rgba(0,0,0,0.02)', 'rgba(0,0,0,0.22)', 'rgba(0,0,0,0.78)']}
          locations={[0, 0.45, 1]}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.heroFooter}>
          <View style={styles.heroText}>
            <Text style={styles.heroTitle} numberOfLines={2}>
              {title}
            </Text>
            {!!subtitle && (
              <Text style={styles.heroSubtitle} numberOfLines={1}>
                {subtitle}
              </Text>
            )}
          </View>
          <View style={styles.heroPlay} importantForAccessibility="no-hide-descendants">
            <Icon name="play" size={18} color="#141312" />
          </View>
        </View>
      </Pressable>
    );
  }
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
    cover: {width: '100%', aspectRatio: 1, borderRadius: radius.shelf, marginBottom: 4},
    hero: {
      aspectRatio: 16 / 10,
      borderRadius: radius.card,
      overflow: 'hidden',
      justifyContent: 'flex-end',
      borderWidth: 0.5,
      borderColor: themeColors.hairline,
      backgroundColor: themeColors.bar,
    },
    heroImage: {...StyleSheet.absoluteFill, borderRadius: radius.card},
    heroFooter: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: 10,
      padding: 14,
    },
    heroText: {flex: 1, gap: 2},
    heroTitle: {color: '#fff', fontSize: 17, fontWeight: '700', lineHeight: 21},
    heroSubtitle: {color: 'rgba(255,255,255,0.82)', fontSize: 12},
    heroPlay: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: 'rgba(255,255,255,0.92)',
      alignItems: 'center',
      justifyContent: 'center',
    },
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

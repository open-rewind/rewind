// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {PropsWithChildren, ReactNode} from 'react';
import {Pressable, StyleSheet, View, useColorScheme} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Artwork from '../rewind-ui/components/Artwork';
import Text from '../rewind-ui/components/Text';
import {palette} from '../rewind-ui/theme/constants';
import {artworkSurface, displayColors} from '../rewind-ui/theme/artworkColors';
import {useArtworkColor} from '../rewind-ui/theme/useArtworkColor';

interface Props {
  artwork?: string | null;
  title?: string;
  byline?: ReactNode;
  subtitle?: ReactNode;
  onArtworkPress?(): void;
}

export function useCollectionArtwork(artwork?: string | null) {
  const light = useColorScheme() === 'light';
  const {swatch, onArtworkLoad} = useArtworkColor(artwork);
  return {
    top: artworkSurface(light, swatch),
    base: artworkSurface(light, undefined),
    controls: displayColors(light),
    onArtworkLoad,
  };
}

export type CollectionArtwork = ReturnType<typeof useCollectionArtwork>;

export function CollectionSurface({
  artwork,
  children,
}: {
  artwork?: string | null;
  children(colors: CollectionArtwork): ReactNode;
}) {
  return children(useCollectionArtwork(artwork));
}

export function CollectionOverview({
  colors,
  artwork,
  title,
  byline,
  subtitle,
  onArtworkPress,
  children,
}: PropsWithChildren<Props & {colors: CollectionArtwork}>) {
  const cover = (
    <Artwork uri={artwork} style={styles.cover} iconSize={52} onLoad={colors.onArtworkLoad} />
  );
  return (
    <View style={styles.overview}>
      {colors.top !== colors.base && (
        <LinearGradient
          pointerEvents="none"
          colors={[colors.top, colors.base]}
          style={StyleSheet.absoluteFill}
        />
      )}
      {onArtworkPress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="保存封面"
          onPress={onArtworkPress}
          style={styles.frame}
        >
          {cover}
        </Pressable>
      ) : (
        <View style={styles.frame}>{cover}</View>
      )}
      {!!title && (
        <Text accessibilityRole="header" style={styles.title}>
          {title}
        </Text>
      )}
      {typeof byline === 'string' ? <Text style={styles.byline}>{byline}</Text> : byline}
      {!!subtitle &&
        (typeof subtitle === 'string' ? <Text style={styles.subtitle}>{subtitle}</Text> : subtitle)}
      {children}
    </View>
  );
}

export default function CollectionHeader(props: PropsWithChildren<Props>) {
  const colors = useCollectionArtwork(props.artwork);
  return <CollectionOverview {...props} colors={colors} />;
}

const styles = StyleSheet.create({
  overview: {
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 22,
    gap: 8,
  },
  frame: {width: '76%', maxWidth: 288},
  cover: {width: '100%', aspectRatio: 1, borderRadius: 12},
  title: {textAlign: 'center', fontSize: 28, fontWeight: '700', color: palette.text, marginTop: 6},
  byline: {textAlign: 'center', fontSize: 16, color: palette.text},
  subtitle: {textAlign: 'center', fontSize: 13, color: palette.secondaryText},
});

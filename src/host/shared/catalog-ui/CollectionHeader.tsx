// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {PropsWithChildren, ReactNode} from 'react';
import {Pressable, StyleSheet, View, useColorScheme} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Artwork from '../rewind-ui/components/Artwork';
import Text from '../rewind-ui/components/Text';
import Icon from '../rewind-ui/components/Icon';
import {useDisplayColors} from '../rewind-ui/theme/useDisplayColors';
import {artworkSurface, displayColors} from '../rewind-ui/theme/artworkColors';
import {useArtworkColor} from '../rewind-ui/theme/useArtworkColor';

interface Props {
  portrait?: boolean;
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
  portrait,
  artwork,
  title,
  byline,
  subtitle,
  onArtworkPress,
  children,
}: PropsWithChildren<Props & {colors: CollectionArtwork}>) {
  const cover = (
    <Artwork
      uri={artwork}
      style={[styles.cover, portrait && styles.round]}
      iconSize={52}
      onLoad={colors.onArtworkLoad}
    />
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
          style={[styles.frame, portrait && styles.portrait]}
        >
          {cover}
        </Pressable>
      ) : (
        <View style={[styles.frame, portrait && styles.portrait]}>{cover}</View>
      )}
      {!!title && (
        <Text accessibilityRole="header" style={[styles.title, {color: colors.controls.text}]}>
          {title}
        </Text>
      )}
      {typeof byline === 'string' ? (
        <Text style={[styles.byline, {color: colors.controls.text}]}>{byline}</Text>
      ) : (
        byline
      )}
      {!!subtitle &&
        (typeof subtitle === 'string' ? (
          <Text style={[styles.subtitle, {color: colors.controls.secondaryText}]}>{subtitle}</Text>
        ) : (
          subtitle
        ))}
      {children}
    </View>
  );
}

export function CollectionTransport({play, shuffle}: {play(): void; shuffle(): void}) {
  const colors = useDisplayColors();
  return (
    <View style={styles.transport}>
      <Pressable
        accessibilityRole="button"
        onPress={play}
        style={({pressed}) => [
          styles.button,
          {backgroundColor: colors.accent, opacity: pressed ? 0.8 : 1},
        ]}
      >
        <Icon name="play" color={colors.onAccent} size={22} />
        <Text style={[styles.buttonLabel, {color: colors.onAccent}]}>播放</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        onPress={shuffle}
        style={({pressed}) => [
          styles.button,
          {backgroundColor: pressed ? colors.elevated : colors.bar},
        ]}
      >
        <Icon name="shuffle" color={colors.text} size={22} />
        <Text style={[styles.buttonLabel, {color: colors.text}]}>随机</Text>
      </Pressable>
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
    paddingTop: 8,
    paddingBottom: 14,
    gap: 6,
  },
  frame: {
    width: '56%',
    maxWidth: 210,
    borderRadius: 14,
    elevation: 6,
    shadowColor: '#14131a',
    backgroundColor: '#88888812',
  },
  portrait: {width: '46%', maxWidth: 170, borderRadius: 999},
  round: {borderRadius: 999},
  cover: {width: '100%', aspectRatio: 1, borderRadius: 14},
  title: {textAlign: 'center', fontSize: 24, fontWeight: '700', marginTop: 6},
  byline: {textAlign: 'center', fontSize: 16},
  subtitle: {textAlign: 'center', fontSize: 13, fontVariant: ['tabular-nums']},
  transport: {alignSelf: 'stretch', flexDirection: 'row', gap: 8, marginTop: 8},
  button: {
    flex: 1,
    minHeight: 48,
    flexDirection: 'row',
    gap: 5,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
  },
  buttonLabel: {fontSize: 15, fontWeight: '700'},
});

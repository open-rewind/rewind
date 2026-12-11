// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useEffect, useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import type {DiscoveryCard, DiscoverySection} from '@openrewind/music/discovery';
import {displayColors} from '../../shared/rewind-ui/theme/artworkColors';
import {useDisplayColors} from '../../shared/rewind-ui/theme/useDisplayColors';
import {radius} from '../../shared/rewind-ui/theme/tokens';
import {errorMessage} from '../../shared/rewind-ui/utils/types';
import Artwork from '../../shared/rewind-ui/components/Artwork';

const lightTones = [
  '#e9dcd5',
  '#d9e4dc',
  '#dae1ea',
  '#ebe3d1',
  '#e3dae8',
  '#d7e5e5',
  '#ecdbe0',
  '#e0e3d6',
];
const darkTones = [
  '#2c201d',
  '#1d2821',
  '#1e2530',
  '#2c261b',
  '#27202d',
  '#1c292a',
  '#2e1f25',
  '#23271e',
];

export default function BrowseCategories({
  section,
  source,
}: {
  section: DiscoverySection;
  source: string;
}) {
  const colors = useDisplayColors();
  const tones = colors.page === displayColors(true).page ? lightTones : darkTones;
  const [cards, setCards] = useState<readonly DiscoveryCard[]>();
  const [failure, setFailure] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setFailure(undefined);
    void section.load?.(controller.signal).then(
      (items) => {
        if (!controller.signal.aborted) setCards(items);
      },
      (error) => {
        if (!controller.signal.aborted) setFailure(errorMessage(error));
      },
    );
    return () => controller.abort();
  }, [attempt, section]);
  if (!cards?.length && !failure) return null;
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={[styles.heading, {color: colors.text}]}>
        {section.title}
      </Text>
      <Text style={{color: colors.secondaryText}}>来自 {source}</Text>
      {failure ? (
        <Pressable onPress={() => setAttempt((value) => value + 1)} style={styles.card}>
          <Text style={{color: colors.accent}}>{failure} · 重试</Text>
        </Pressable>
      ) : (
        <View style={styles.grid}>
          {cards?.map((card, index) => (
            <Pressable
              key={card.id}
              accessibilityRole="button"
              onPress={card.open}
              style={({pressed}) => [
                styles.card,
                {backgroundColor: tones[index % tones.length]},
                pressed && {opacity: 0.78},
              ]}
            >
              {card.artwork ? (
                <Artwork uri={card.artwork} style={styles.artwork} />
              ) : (
                <View
                  pointerEvents="none"
                  style={[styles.artwork, styles.placeholder, {borderColor: colors.hairline}]}
                />
              )}
              <Text style={[styles.label, {color: colors.text}]}>{card.title}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {gap: 6, marginBottom: 20},
  heading: {fontSize: 21, fontWeight: '700'},
  grid: {flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 4},
  card: {
    width: '48.4%',
    minHeight: 82,
    borderRadius: radius.shelf,
    justifyContent: 'flex-end',
    padding: 13,
    overflow: 'hidden',
  },
  artwork: {
    position: 'absolute',
    width: 58,
    height: 58,
    right: -8,
    bottom: -8,
    borderRadius: 10,
    transform: [{rotate: '18deg'}],
  },
  placeholder: {backgroundColor: 'rgba(128,124,118,0.14)', borderWidth: 0.5},
  label: {fontSize: 16, fontWeight: '700'},
});

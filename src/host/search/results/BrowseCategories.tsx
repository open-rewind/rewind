// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useEffect, useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import type {DiscoveryCard, DiscoverySection} from '@openrewind/music/discovery';
import LinearGradient from 'react-native-linear-gradient';
import Icon from '../../shared/rewind-ui/components/Icon';
import {useDisplayColors} from '../../shared/rewind-ui/theme/useDisplayColors';
import {radius} from '../../shared/rewind-ui/theme/tokens';
import {errorMessage} from '../../shared/rewind-ui/utils/types';
import Artwork from '../../shared/rewind-ui/components/Artwork';

const tones = [
  '#a43950',
  '#086962',
  '#4357aa',
  '#a04d24',
  '#76509f',
  '#136180',
  '#a53465',
  '#536b37',
];

export default function BrowseCategories({
  section,
  source,
}: {
  section: DiscoverySection;
  source: string;
}) {
  const colors = useDisplayColors();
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
      <View style={styles.headingRow}>
        <Text accessibilityRole="header" style={[styles.heading, {color: colors.text}]}>
          {section.title}
        </Text>
        <Text style={{color: colors.secondaryText, fontSize: 13}}>{source}</Text>
      </View>
      {failure ? (
        <Pressable onPress={() => setAttempt((value) => value + 1)} style={styles.retry}>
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
              <LinearGradient
                pointerEvents="none"
                style={StyleSheet.absoluteFill}
                start={{x: 0, y: 0}}
                end={{x: 1, y: 1}}
                colors={['#00000022', '#ffffff1c']}
              />
              {card.artwork ? (
                <Artwork uri={card.artwork} style={styles.artwork} />
              ) : (
                <View
                  pointerEvents="none"
                  importantForAccessibility="no-hide-descendants"
                  style={styles.disc}
                >
                  <Icon name="album" color="#ffffff42" size={91} />
                </View>
              )}
              <Text style={styles.label} numberOfLines={2}>
                {card.title}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {gap: 6, marginBottom: 20},
  headingRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heading: {fontSize: 21, fontWeight: '700', flexShrink: 1},
  retry: {minHeight: 48, justifyContent: 'center'},
  grid: {flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 4},
  card: {
    width: '48.4%',
    minHeight: 90,
    borderRadius: radius.shelf,
    justifyContent: 'flex-start',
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
  disc: {position: 'absolute', bottom: -29, right: -22, transform: [{rotate: '-18deg'}]},
  label: {fontSize: 18, fontWeight: '700', color: '#fff', marginRight: 14},
});

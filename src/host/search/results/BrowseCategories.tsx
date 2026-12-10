// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useEffect, useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import type {DiscoveryCard, DiscoverySection} from '@openrewind/music/discovery';
import {useDisplayColors} from '../../shared/rewind-ui/theme/useDisplayColors';
import {radius} from '../../shared/rewind-ui/theme/tokens';
import {errorMessage} from '../../shared/rewind-ui/utils/types';
import Artwork from '../../shared/rewind-ui/components/Artwork';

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
          {cards?.map((card) => (
            <Pressable
              key={card.id}
              accessibilityRole="button"
              onPress={card.open}
              style={({pressed}) => [
                styles.card,
                {backgroundColor: pressed ? colors.elevated : colors.bar},
              ]}
            >
              {card.artwork && <Artwork uri={card.artwork} style={styles.artwork} />}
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
  grid: {flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4},
  card: {
    width: '48%',
    minHeight: 80,
    borderRadius: radius.shelf,
    justifyContent: 'flex-end',
    padding: 12,
    overflow: 'hidden',
  },
  artwork: {
    position: 'absolute',
    width: 60,
    height: 60,
    right: -6,
    bottom: -5,
    transform: [{rotate: '18deg'}],
  },
  label: {fontSize: 16, fontWeight: '700'},
});

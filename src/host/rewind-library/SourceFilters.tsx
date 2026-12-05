// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {Pressable, StyleSheet, Text, View} from 'react-native';
import {palette} from '../shared/rewind-ui/theme/constants';

export default function SourceFilters({
  sources,
  selected,
  onChange,
}: {
  sources: readonly {id: string; name: string}[];
  selected?: string;
  onChange(id: string): void;
}) {
  if (!sources.length) return null;
  return (
    <View accessibilityRole="tablist" style={styles.choices}>
      {[{id: '', name: '全部'}, ...sources].map(({id, name}) => {
        const active = id === (selected ?? '');
        return (
          <Pressable
            key={id}
            accessibilityRole="tab"
            accessibilityState={{selected: active}}
            onPress={() => onChange(id)}
            style={[styles.choice, active && styles.activeChoice]}
          >
            <Text style={active ? styles.activeLabel : styles.label}>{name}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  choices: {flexDirection: 'row', flexWrap: 'wrap', gap: 6},
  choice: {
    minHeight: 48,
    paddingHorizontal: 12,
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: palette.surface,
  },
  activeChoice: {backgroundColor: palette.accent},
  activeLabel: {fontWeight: '600', color: palette.onAccent},
  label: {color: palette.text},
});

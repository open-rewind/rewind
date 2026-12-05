// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {Pressable, StyleSheet, Text, View} from 'react-native';
import {useDisplayColors} from '../shared/rewind-ui/theme/useDisplayColors';

export default function SourceFilters({
  sources,
  selected,
  onChange,
}: {
  sources: readonly {id: string; name: string}[];
  selected?: string;
  onChange(id: string): void;
}) {
  const colors = useDisplayColors();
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
            style={[styles.choice, {backgroundColor: active ? colors.accent : colors.bar}]}
          >
            <Text
              style={[
                active && styles.activeLabel,
                {color: active ? colors.onAccent : colors.text},
              ]}
            >
              {name}
            </Text>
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
  },
  activeLabel: {fontWeight: '600'},
});

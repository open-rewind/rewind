// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {Pressable, ScrollView, StyleSheet, Text} from 'react-native';
import {useDisplayColors} from '../theme/useDisplayColors';

export default function ScopeChips<T extends string>({
  items,
  selected,
  onChange,
  label,
}: {
  items: readonly {id: T; name: string}[];
  selected: T;
  onChange(id: NoInfer<T>): void;
  label: string;
}) {
  const colors = useDisplayColors();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="tablist"
      accessibilityLabel={label}
      style={styles.scroll}
      contentContainerStyle={styles.row}
    >
      {items.map(({id, name}) => {
        const active = selected === id;
        return (
          <Pressable
            key={id}
            accessibilityRole="tab"
            hitSlop={{top: 4, bottom: 4}}
            accessibilityState={{selected: active}}
            onPress={() => onChange(id)}
            style={({pressed}) => [
              styles.chip,
              {backgroundColor: active ? colors.text : pressed ? colors.elevated : colors.bar},
            ]}
          >
            <Text
              style={{
                color: active ? colors.page : colors.text,
                fontSize: 13,
                fontWeight: '600',
              }}
            >
              {name}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {flexGrow: 0, flexShrink: 1},
  row: {paddingHorizontal: 20, paddingVertical: 4, gap: 6, alignItems: 'center'},
  chip: {minHeight: 40, paddingHorizontal: 14, borderRadius: 999, justifyContent: 'center'},
});

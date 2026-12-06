// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {Pressable, ScrollView, StyleSheet} from 'react-native';
import SourceMark from '../shared/catalog-ui/SourceMark';
import {sourceIds} from '../shared/catalog-ui/services/sourceIds';
import locales from '../shared/rewind-ui/locales';
import {useDisplayColors} from '../shared/rewind-ui/theme/useDisplayColors';

const order = [sourceIds.local, sourceIds.netEase, sourceIds.qqMusic];
const rank = (id: string) => order.findIndex((sourceId) => sourceId === id) + 1 || order.length + 1;

export default function SourceFilterBar({
  sources,
  selected,
  onChange,
}: {
  sources: readonly {id: string; name: string}[];
  selected?: string;
  onChange(id: string): void;
}) {
  const colors = useDisplayColors();
  if (sources.length < 2) return null;
  const all = {id: '', name: locales.SEARCH_ALL_SOURCES};
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="tablist"
      accessibilityLabel={locales.SOURCES}
      style={styles.row}
      contentContainerStyle={styles.content}
    >
      {[all, ...[...sources].sort((a, b) => rank(a.id) - rank(b.id))].map(({id, name}) => {
        const active = id === (selected ?? '');
        return (
          <Pressable
            key={id}
            accessibilityRole="tab"
            accessibilityLabel={name}
            accessibilityState={{selected: active}}
            android_ripple={{color: colors.border, borderless: false}}
            onPress={() => onChange(id)}
            style={[
              styles.option,
              active && {backgroundColor: colors.elevated, borderColor: colors.accent},
            ]}
          >
            <SourceMark id={id} name={name} />
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: {flexGrow: 0, flexShrink: 0},
  content: {paddingHorizontal: 20, paddingBottom: 8, gap: 8},
  option: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});

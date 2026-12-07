// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useState, useSyncExternalStore} from 'react';
import {Pressable, ScrollView, StyleSheet, View} from 'react-native';
import type {PluginViewProps} from '@openrewind/core';
import {Icon} from '../shared/rewind-ui/components';
import Text from '../shared/rewind-ui/components/Text';
import {palette} from '../shared/rewind-ui/theme/constants';
import locales from '../shared/rewind-ui/locales';
import {Collections, Downloads, type LibraryCategory} from './LibrarySongs';
import HomeContent from './HomeContent';
import SourceFilterBar from './SourceFilterBar';
import SourceFilters from './SourceFilters';
import {useLibrarySources} from './useLibrarySources';
import {rewindSource} from '../shared/catalog-ui/services/sourceIds';

const categories = [
  {id: 'playlists', name: locales.LIBRARY_PLAYLISTS},
  {id: 'liked', name: locales.LIBRARY_SONGS},
  {id: 'artists', name: locales.LIBRARY_ARTISTS},
  {id: 'albums', name: locales.LIBRARY_ALBUMS},
  {id: 'downloads', name: locales.LIBRARY_DOWNLOADS},
] satisfies {id: LibraryCategory | 'playlists'; name: string}[];

export default function LibraryHome({ctx}: PluginViewProps) {
  const [category, setCategory] = useState<LibraryCategory | 'playlists'>('playlists');
  const [sourceId, setSourceId] = useState('');
  const sources = useLibrarySources(ctx, category === 'downloads');
  const selection = sources.some(({id}) => id === sourceId) ? sourceId : '';
  useSyncExternalStore(
    (listener) => ctx.ui.subscribe(listener),
    () => ctx.ui.getRevision(),
  );
  const navigate = ctx.rewindUi.navigate;
  const local = ctx.ui.pages().some(({id}) => id === 'LocalMusic');
  return (
    <View style={styles.root}>
      <SourceFilterBar sources={sources} selected={selection} onChange={setSourceId} />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filters}
        contentContainerStyle={styles.filterContent}
      >
        <SourceFilters
          sources={categories}
          selected={category}
          includeAll={false}
          onChange={setCategory as (id: string) => void}
        />
      </ScrollView>
      {category === 'playlists' ? (
        <HomeContent
          sourceFilter={selection}
          navigation={{navigate, goBack: () => void ctx.ui.back()}}
          header={
            local &&
            (!selection || selection === rewindSource.id) && (
              <Pressable
                accessibilityRole="button"
                onPress={() => navigate('LocalMusic')}
                style={({pressed}) => [
                  styles.local,
                  pressed && {backgroundColor: palette.elevated},
                ]}
              >
                <Icon name="headphones" size={21} />
                <Text style={styles.label}>{locales.DEVICE_MUSIC}</Text>
                <Icon name="chevron-right" size={18} color={palette.secondaryText} />
              </Pressable>
            )
          }
        />
      ) : category === 'downloads' ? (
        <Downloads sourceId={selection} />
      ) : (
        <Collections key={category} category={category} query="" selection={selection} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1},
  filters: {flexGrow: 0, flexShrink: 0, marginBottom: 8},
  filterContent: {paddingHorizontal: 20},
  local: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    gap: 12,
  },
  label: {flex: 1, fontSize: 16},
});

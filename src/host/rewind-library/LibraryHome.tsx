// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useState, useSyncExternalStore} from 'react';
import {FlatList, Pressable, StyleSheet, Text, TextInput, View} from 'react-native';
import type {PluginViewProps} from '@openrewind/core';
import {Icon} from '../shared/rewind-ui/components';
import ActionMenu from '../shared/rewind-ui/components/ActionMenu';
import ScopeChips from '../shared/rewind-ui/components/ScopeChips';
import MediaRow from '../shared/rewind-ui/components/MediaRow';
import {useDisplayColors} from '../shared/rewind-ui/theme/useDisplayColors';
import {useOptionalService} from '../shared/rewind-ui/useOptionalService';
import {trackKey} from '../music-library';
import locales from '../shared/rewind-ui/locales';
import {Collections, Downloads, type LibraryCategory} from './LibrarySongs';
import HomeContent from './HomeContent';
import {useLibrarySources} from './useLibrarySources';
import {rewindSource} from '../shared/catalog-ui/services/sourceIds';
import {fromTrack} from '../shared/catalog-ui/services/cordisTracks';
import {showTrackDetails} from '../shared/rewind-ui/modals/commands';

type Category = LibraryCategory | 'playlists' | 'history';
const categories: {id: Category; name: string}[] = [
  {id: 'playlists', name: locales.LIBRARY_PLAYLISTS},
  {id: 'liked', name: '喜爱歌曲'},
  {id: 'artists', name: locales.LIBRARY_ARTISTS},
  {id: 'albums', name: locales.LIBRARY_ALBUMS},
  {id: 'downloads', name: locales.LIBRARY_DOWNLOADS},
  {id: 'history', name: locales.RECENT_PLAY},
];
const sorting = [
  {id: 'added', title: '最近添加'},
  {id: 'recent', title: '最近播放'},
  {id: 'title', title: '标题'},
] as const;
const noEvents = () => () => {};
const empty = [] as const;
const deviceId = 'device-files';

export default function LibraryHome({ctx, params}: PluginViewProps) {
  const colors = useDisplayColors();
  const filterOpen = (params as {filterOpen?: boolean} | undefined)?.filterOpen;
  const [category, setCategory] = useState<Category>('playlists');
  const [sourceId, setSourceId] = useState('');
  const [input, setInput] = useState('');
  const [grid, setGrid] = useState(false);
  const [sort, setSort] = useState<(typeof sorting)[number]['id']>('added');
  const query = filterOpen ? input.trim().toLocaleLowerCase() : '';
  const available = useLibrarySources(ctx, category === 'downloads');
  const local = useSyncExternalStore(
    (notify) => ctx.ui.subscribe(notify),
    () => ctx.ui.pages().some(({id}) => id === 'LocalMusic'),
  );
  const sources = [
    {id: '', name: '全部来源'},
    ...available.map((source) =>
      source.id === rewindSource.id ? {...source, name: '回听'} : source,
    ),
    ...(local ? [{id: deviceId, name: '设备文件'}] : []),
  ];
  const selection = sources.find(({id}) => id === sourceId) ?? sources[0];
  const navigate = ctx.rewindUi.navigate;
  const history = useOptionalService(ctx, 'history');
  const recent = useSyncExternalStore(
    (notify) => (category === 'history' ? (history?.subscribe(notify) ?? noEvents()) : noEvents()),
    () => (category === 'history' ? (history?.snapshot() ?? empty) : empty),
  );
  const historyItems = recent.filter(
    ({track}) =>
      (!selection.id || selection.id === track.ref.sourceId) &&
      [track.title, ...track.artists].some((text) => text.toLocaleLowerCase().includes(query)),
  );
  if (sort === 'title')
    historyItems.sort((a, b) => a.track.title.localeCompare(b.track.title, 'zh-CN'));
  const gridAvailable = category === 'playlists' || category === 'artists' || category === 'albums';
  return (
    <View style={styles.root}>
      <View style={styles.filters}>
        <ActionMenu
          label="筛选来源"
          actions={sources.map(({id, name}) => ({
            id,
            title: name,
            icon: id ? 'music-note' : 'layers-outline',
            selected: id === selection.id,
            run: () => setSourceId(id),
          }))}
          triggerStyle={[styles.source, {backgroundColor: colors.bar}]}
        >
          <Text numberOfLines={1} style={[styles.label, {color: colors.text}]}>
            {selection.name}
          </Text>
          <Icon name="chevron-down" size={17} color={colors.secondaryText} />
        </ActionMenu>
        <View style={[styles.split, {backgroundColor: colors.hairline}]} />
        <ScopeChips
          items={categories}
          selected={category}
          onChange={setCategory}
          label="资料库分类"
        />
      </View>
      {filterOpen && (
        <TextInput
          autoFocus
          accessibilityLabel="筛选资料库"
          placeholder="筛选资料库"
          value={input}
          onChangeText={setInput}
          placeholderTextColor={colors.secondaryText}
          style={[styles.input, {backgroundColor: colors.bar, color: colors.text}]}
        />
      )}
      <View style={styles.tools}>
        <ActionMenu
          label="排序"
          actions={sorting.map(({id, title}) => ({
            id,
            title,
            icon: 'sort',
            selected: sort === id,
            run: () => setSort(id),
          }))}
          triggerStyle={styles.tool}
        >
          <Icon name="sort-variant" size={19} color={colors.secondaryText} />
          <Text style={{color: colors.secondaryText}}>排序</Text>
        </ActionMenu>
        {gridAvailable && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={grid ? '切换列表' : '切换网格'}
            style={styles.tool}
            onPress={() => setGrid(!grid)}
          >
            <Icon
              name={grid ? 'format-list-bulleted' : 'view-grid-outline'}
              size={21}
              color={colors.secondaryText}
            />
          </Pressable>
        )}
      </View>
      {selection.id === deviceId ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => navigate('LocalMusic')}
          style={[styles.device, {backgroundColor: colors.bar}]}
        >
          <Icon name="headphones" size={22} />
          <Text style={[styles.deviceLabel, {color: colors.text}]}>{locales.DEVICE_MUSIC}</Text>
          <Icon name="chevron-right" size={20} color={colors.secondaryText} />
        </Pressable>
      ) : category === 'playlists' ? (
        <HomeContent
          sourceFilter={selection.id}
          navigation={{navigate, goBack: () => void ctx.ui.back()}}
          query={query}
          sort={sort}
          grid={grid}
        />
      ) : category === 'downloads' ? (
        <Downloads sourceId={selection.id} query={query} sort={sort} />
      ) : category === 'history' ? (
        <FlatList
          contentContainerStyle={styles.history}
          data={historyItems}
          keyExtractor={({track}) => trackKey(track.ref)}
          ListEmptyComponent={
            <Text style={[styles.empty, {color: colors.secondaryText}]}>暂无播放记录</Text>
          }
          renderItem={({item: {track}, index}) => (
            <MediaRow
              title={track.title}
              artwork={track.artwork}
              subtitle={[
                track.artists.join(' / '),
                !selection.id && ctx.sources.get(track.ref.sourceId)?.name,
              ]
                .filter(Boolean)
                .join(' · ')}
              onMorePress={() => showTrackDetails({song: fromTrack(track)})}
              onPress={() => {
                const tracks = historyItems.map(({track}) => track);
                ctx.queue.replace(tracks, index, {shuffle: false, contextTitle: '最近播放'});
                void ctx.playback.play().catch(ctx.rewindUi.reportError);
              }}
            />
          )}
        />
      ) : (
        <Collections
          key={category}
          category={category}
          query={query}
          selection={selection.id}
          sort={sort}
          grid={gridAvailable && grid}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1},
  filters: {flexDirection: 'row', alignItems: 'center', paddingLeft: 20, gap: 6},
  source: {minHeight: 44, flexDirection: 'row', gap: 4, paddingHorizontal: 10, maxWidth: 140},
  label: {flexShrink: 1, fontSize: 13, fontWeight: '600'},
  split: {width: 0.5, height: 24, marginLeft: 2, marginRight: -12},
  tools: {flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 20},
  tool: {
    minHeight: 44,
    minWidth: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  input: {marginHorizontal: 20, minHeight: 44, borderRadius: 999, paddingHorizontal: 16},
  device: {
    marginHorizontal: 20,
    paddingHorizontal: 14,
    minHeight: 55,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  deviceLabel: {flex: 1, fontSize: 16},
  history: {paddingHorizontal: 20},
  empty: {paddingVertical: 32, textAlign: 'center'},
});

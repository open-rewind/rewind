// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useEffect, useRef, useState, useSyncExternalStore} from 'react';
import {Pressable, StyleSheet, Text, TextInput, View} from 'react-native';
import type {PluginViewProps} from '@openrewind/core';
import {Icon} from '../shared/rewind-ui/components';
import ActionMenu from '../shared/rewind-ui/components/ActionMenu';

import ScopeChips from '../shared/rewind-ui/components/ScopeChips';
import SourceMark from '../shared/catalog-ui/SourceMark';
import {useDisplayColors} from '../shared/rewind-ui/theme/useDisplayColors';
import {allFavoritesSourceId} from './AllFavorites';
import locales from '../shared/rewind-ui/locales';
import {Collections, AllCollections} from './LibrarySongs';
import HomeContent from './HomeContent';
import {useLibrarySources} from './useLibrarySources';
import {rewindSource} from '../shared/catalog-ui/services/sourceIds';

type Category = 'all' | 'playlists' | 'albums' | 'artists';
const categories: {id: Category; name: string}[] = [
  {id: 'all', name: '全部'},
  {id: 'playlists', name: locales.LIBRARY_PLAYLISTS},
  {id: 'albums', name: locales.LIBRARY_ALBUMS},
  {id: 'artists', name: locales.LIBRARY_ARTISTS},
];
const sorting = [
  {id: 'added', title: '最近添加'},
  {id: 'recent', title: '最近播放'},
  {id: 'title', title: '标题'},
] as const;
const deviceId = 'device-files';

export default function LibraryHome({ctx, params}: PluginViewProps) {
  const colors = useDisplayColors();
  const viewParams = params as {filterOpen?: boolean; createRequest?: number} | undefined;
  const filterOpen = viewParams?.filterOpen;
  const createRequest = viewParams?.createRequest ?? 0;
  const [category, setCategory] = useState<Category>('all');
  const [sourceId, setSourceId] = useState('');
  const [input, setInput] = useState('');
  const [grid, setGrid] = useState(false);
  const [sort, setSort] = useState<(typeof sorting)[number]['id']>('added');
  const [creating, setCreating] = useState(false);
  const lastCreate = useRef(0);
  useEffect(() => {
    if (createRequest > lastCreate.current) {
      lastCreate.current = createRequest;
      setCategory('playlists');
      setCreating(true);
    }
  }, [createRequest]);
  const query = filterOpen ? input.trim().toLocaleLowerCase() : '';
  const available = useLibrarySources(ctx, false);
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
  const downloads = useSyncExternalStore(
    ctx.musicLibrary.subscribe,
    () => ctx.musicLibrary.snapshot().filter((item) => item.offlineFile).length,
  );
  const shortcut = (title: string, icon: string, action: () => void, subtitle?: string) => (
    <Pressable
      accessibilityRole="button"
      onPress={action}
      style={({pressed}) => [
        styles.shortcut,
        {backgroundColor: pressed ? colors.elevated : colors.bar},
      ]}
    >
      <Icon name={icon} color={colors.accent} size={26} />
      <View style={{flex: 1}}>
        <Text style={{fontSize: 15, fontWeight: '700', color: colors.text}}>{title}</Text>
        {subtitle && (
          <Text style={{fontSize: 13, color: colors.secondaryText, marginTop: 3}}>{subtitle}</Text>
        )}
      </View>
    </Pressable>
  );
  return (
    <View style={styles.root}>
      {filterOpen && (
        <View style={[styles.inputBox, {backgroundColor: colors.bar}]}>
          <Icon name="magnify" size={18} color={colors.secondaryText} />
          <TextInput
            autoFocus
            accessibilityLabel="筛选资料库"
            placeholder="筛选资料库"
            value={input}
            onChangeText={setInput}
            placeholderTextColor={colors.secondaryText}
            style={[styles.input, {color: colors.text}]}
          />
          {!!input && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="清空筛选"
              hitSlop={8}
              onPress={() => setInput('')}
            >
              <Icon name="close" size={18} color={colors.secondaryText} />
            </Pressable>
          )}
        </View>
      )}
      {!filterOpen && (
        <View style={styles.shortcuts}>
          {shortcut(
            '喜爱歌曲',
            'heart',
            () =>
              navigate('PlaylistPage', {
                sourceId: allFavoritesSourceId,
                id: 'all',
                title: '喜爱歌曲',
              }),
            '全部来源',
          )}
          {shortcut(
            '已下载',
            'download-circle-outline',
            () => navigate('LibrarySongs', {category: 'downloads'}),
            downloads + ' 首',
          )}
        </View>
      )}
      <View>
        <ScopeChips
          items={categories}
          selected={category}
          onChange={setCategory}
          label="资料库分类"
        />
      </View>
      <View style={styles.tools}>
        <ActionMenu
          label="筛选来源"
          actions={sources.map(({id, name}) => ({
            id,
            title: name,
            icon: !id
              ? 'layers-outline'
              : id === rewindSource.id
                ? 'heart'
                : id === deviceId
                  ? 'headphones'
                  : 'music-note',
            leading:
              id && id !== rewindSource.id && id !== deviceId ? (
                <SourceMark id={id} name={name} />
              ) : undefined,
            selected: id === selection.id,
            run: () => (id === deviceId ? navigate('LocalMusic') : setSourceId(id)),
          }))}
          triggerStyle={styles.source}
        >
          <Icon name="layers-outline" size={18} color={colors.secondaryText} />
          <Text
            numberOfLines={1}
            style={[styles.label, {color: selection.id ? colors.accent : colors.text}]}
          >
            {selection.name}
          </Text>
          <Icon
            name="chevron-down"
            size={17}
            color={selection.id ? colors.accent : colors.secondaryText}
          />
        </ActionMenu>
        <ActionMenu
          label="排序"
          actions={sorting.map(({id, title}) => ({
            id,
            title,
            icon:
              id === 'title'
                ? 'sort-alphabetical-ascending'
                : id === 'recent'
                  ? 'history'
                  : 'clock-outline',
            selected: sort === id,
            run: () => setSort(id),
          }))}
          triggerStyle={styles.tool}
        >
          <Icon name="sort-variant" size={19} color={colors.secondaryText} />
          <Text style={{color: colors.secondaryText}}>
            {sorting.find(({id}) => id === sort)?.title ?? '排序'}
          </Text>
        </ActionMenu>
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
      </View>
      {category === 'all' ? (
        <AllCollections query={query} selection={selection.id} grid={grid} sort={sort} />
      ) : category === 'playlists' ? (
        <HomeContent
          create={creating}
          onCreateClose={() => setCreating(false)}
          sourceFilter={selection.id}
          navigation={{navigate, goBack: () => void ctx.ui.back()}}
          query={query}
          sort={sort}
          grid={grid}
        />
      ) : (
        <Collections
          key={category}
          category={category}
          query={query}
          selection={selection.id}
          sort={sort}
          grid={grid}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1},
  shortcuts: {paddingHorizontal: 20, gap: 12, flexDirection: 'row', marginBottom: 14},
  shortcut: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 72,
    borderRadius: 14,
  },
  source: {
    flex: 1,
    justifyContent: 'flex-start',
    minHeight: 48,
    flexDirection: 'row',
    gap: 5,
    marginRight: 8,
  },
  label: {flexShrink: 1, fontSize: 13, fontWeight: '600'},
  tools: {flexDirection: 'row', alignItems: 'center', paddingLeft: 20, paddingRight: 12, gap: 8},
  tool: {
    minHeight: 44,
    minWidth: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  inputBox: {
    marginHorizontal: 20,
    minHeight: 44,
    borderRadius: 999,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  input: {flex: 1, minHeight: 44},
});

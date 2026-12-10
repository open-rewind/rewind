// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useEffect, useMemo, useReducer} from 'react';
import {ActivityIndicator, FlatList, Pressable, StyleSheet, View} from 'react-native';
import Text from './Text';
import MediaRow from './MediaRow';
import {useDisplayColors} from '../theme/useDisplayColors';
import {errorMessage} from '../utils/types';
import LibraryGridTile from '../../../rewind-library/LibraryGridTile';
import Icon from './Icon';

export interface MediaResult extends React.ComponentProps<typeof MediaRow> {
  id: string;
  identity?: string;
}
export interface MediaResultSource {
  id: string;
  name: string;
  login?: () => void;
  read(offset: number, signal: AbortSignal): Promise<{items: MediaResult[]; next?: number}>;
  subscribe?(refresh: () => void): () => void;
}

class SourcePage {
  items = new Map<string, MediaResult>();
  next: number | undefined = 0;
  request?: AbortController;
  error?: string;
  constructor(
    readonly source: MediaResultSource,
    readonly changed: () => void,
  ) {}
  load = async () => {
    if (this.request || this.next === undefined || this.source.login) return;
    const request = new AbortController();
    this.request = request;
    this.error = undefined;
    this.changed();
    try {
      const page = await this.source.read(this.next, request.signal);
      request.signal.throwIfAborted();
      for (const item of page.items) this.items.set(item.id, item);
      this.next = page.next;
    } catch (error) {
      if (!request.signal.aborted) this.error = errorMessage(error);
    } finally {
      if (this.request === request) {
        this.request = undefined;
        this.changed();
      }
    }
  };
  cancel = () => {
    this.request?.abort();
    this.request = undefined;
  };
  refresh = () => {
    this.cancel();
    this.items.clear();
    this.next = 0;
    void this.load();
  };
}

export default function PagedMediaList({
  sources,
  filter = '',
  rowSource,
  emptyLabel = '暂无内容',
  grid = false,
  compare,
  hideSource = false,
}: {
  sources: readonly MediaResultSource[];
  filter?: string;
  rowSource?(source: MediaResultSource): MediaResult['trailing'];
  emptyLabel?: string;
  grid?: boolean;
  compare?(a: MediaResult, b: MediaResult): number;
  hideSource?: boolean;
}) {
  const colors = useDisplayColors();
  const [, changed] = useReducer((n: number) => n + 1, 0);
  const pages = useMemo(() => sources.map((source) => new SourcePage(source, changed)), [sources]);
  useEffect(() => {
    const stops = pages.map((page) => {
      page.refresh();
      return page.source.subscribe?.(page.refresh);
    });
    return () => {
      pages.forEach((page) => page.cancel());
      stops.forEach((stop) => stop?.());
    };
  }, [pages]);
  const term = filter.trim().toLocaleLowerCase();
  const seen = new Set<string>();
  const entries = pages.map((page) =>
    [...page.items.values()].filter((item) => {
      if (
        term &&
        ![item.title, item.subtitle].some((value) => value?.toLocaleLowerCase().includes(term))
      )
        return false;
      if (!item.identity) return true;
      if (seen.has(item.identity)) return false;
      seen.add(item.identity);
      return true;
    }),
  );
  const data: {item: MediaResult; source: MediaResultSource}[] = [];
  for (let row = 0; entries.some((items) => row < items.length); row++) {
    entries.forEach((items, group) => {
      const item = items[row];
      if (item) data.push({item, source: pages[group].source});
    });
  }
  const more = () => {
    for (const page of pages) if (!page.error) void page.load();
  };
  if (compare) data.sort((a, b) => compare(a.item, b.item));
  return (
    <FlatList
      key={grid ? 'grid' : 'list'}
      numColumns={grid ? 2 : 1}
      contentContainerStyle={styles.content}
      data={data}
      keyExtractor={({item, source}) => JSON.stringify([source.id, item.id])}
      refreshing={pages.some((page) => !!page.request && !page.items.size)}
      onRefresh={() => pages.forEach((page) => page.refresh())}
      onEndReached={term ? undefined : more}
      renderItem={({item: {item, source}}) => {
        const subtitle =
          rowSource || hideSource
            ? item.subtitle
            : [item.subtitle, source.name].filter(Boolean).join(' · ');
        return grid ? (
          <LibraryGridTile
            title={item.title}
            subtitle={subtitle}
            artwork={item.artwork}
            round={item.round}
            open={item.onPress}
          />
        ) : (
          <MediaRow
            {...item}
            subtitle={subtitle}
            trailing={rowSource ? rowSource(source) : item.trailing}
          />
        );
      }}
      ListEmptyComponent={
        pages.every(
          (page) => !page.request && !page.source.login && !page.error && page.next === undefined,
        ) ? (
          <View style={styles.empty}>
            <Icon name="music-box-multiple-outline" size={32} color={colors.secondaryText} />
            <Text style={{color: colors.secondaryText}}>{emptyLabel}</Text>
          </View>
        ) : undefined
      }
      ListFooterComponent={
        <View>
          {pages.map((page) => {
            const {source} = page;
            if (page.request)
              return <ActivityIndicator key={source.id} accessibilityLabel={source.name} />;
            const label = source.login
              ? '登录' + source.name
              : page.error
                ? source.name + ' · ' + page.error + ' · 重试'
                : term && page.next !== undefined
                  ? '继续加载' + source.name
                  : '';
            return label ? (
              <Pressable
                key={source.id}
                accessibilityRole="button"
                onPress={source.login ?? page.load}
              >
                <Text style={[styles.status, {color: colors.secondaryText}]}>{label}</Text>
              </Pressable>
            ) : null;
          })}
        </View>
      }
    />
  );
}
const styles = StyleSheet.create({
  content: {paddingHorizontal: 20, paddingBottom: 16},
  status: {paddingVertical: 16},
  empty: {alignItems: 'center', paddingVertical: 48, gap: 10},
});

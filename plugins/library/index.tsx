// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useCallback, useEffect, useRef, useState} from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type {Context, PluginManifest} from '@openrewind/core';
import type {MusicSource, Track} from '@openrewind/music';

export const manifest = {
  id: 'org.openrewind.library',
  name: '音乐库',
  version: '1.0.0',
  apiVersion: 1,
} satisfies PluginManifest;
export const name = 'library';
export const inject = ['ui', 'sources', 'playback', 'queue'];

interface Results {
  tracks: readonly Track[];
  cursor?: string;
  loading: boolean;
  error?: string;
}

function Library({ctx}: {ctx: Context}) {
  const [sources, setSources] = useState(() => ctx.sources.list());
  const [sourceId, setSourceId] = useState(() => sources[0]?.id);
  const [input, setInput] = useState('');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Results>({tracks: [], loading: false});
  const [playError, setPlayError] = useState<string>();
  const [playingId, setPlayingId] = useState<string>();
  const request = useRef<AbortController | null>(null);
  const active = useRef(true);
  const playBusy = useRef(false);
  const source = sources.find((candidate) => candidate.id === sourceId);

  useEffect(() => {
    const sync = () => {
      const available = ctx.sources.list();
      setSources(available);
      setSourceId((current) =>
        available.some((item) => item.id === current) ? current : available[0]?.id,
      );
    };
    const dispose = ctx.sources.subscribe(sync);
    sync();
    return () => {
      void dispose();
    };
  }, [ctx]);

  const load = useCallback(async (provider: MusicSource, term: string, cursor?: string) => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setResults((previous) => ({
      tracks: cursor === undefined ? [] : previous.tracks,
      cursor,
      loading: true,
    }));
    try {
      const page = await provider.search(term, {signal: controller.signal, cursor});
      if (controller.signal.aborted) return;
      setResults((previous) => {
        const tracks = cursor === undefined ? [] : [...previous.tracks];
        const seen = new Set(tracks.map((track) => JSON.stringify(track.ref)));
        for (const track of page.tracks) {
          const identity = JSON.stringify(track.ref);
          if (!seen.has(identity)) {
            tracks.push(track);
            seen.add(identity);
          }
        }
        return {tracks, cursor: page.cursor, loading: false};
      });
    } catch (cause) {
      if (!controller.signal.aborted) {
        setResults((previous) => ({
          ...previous,
          loading: false,
          error: cause instanceof Error ? cause.message : String(cause),
        }));
      }
    }
  }, []);

  useEffect(() => {
    setPlayError(undefined);
    if (source) void load(source, query);
    else setResults({tracks: [], loading: false});
    return () => request.current?.abort();
  }, [source, query, load]);

  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      request.current?.abort();
    };
  }, []);

  const play = async (track: Track, index: number) => {
    if (playBusy.current) return;
    playBusy.current = true;
    setPlayingId(JSON.stringify(track.ref));
    setPlayError(undefined);
    try {
      ctx.queue.replace(results.tracks, index);
      await ctx.playback.play();
    } catch (cause) {
      if (active.current) setPlayError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      playBusy.current = false;
      if (active.current) setPlayingId(undefined);
    }
  };

  const search = () => {
    const next = input.trim();
    if (next === query && source) void load(source, next);
    else setQuery(next);
  };

  return (
    <View style={styles.page}>
      <View style={styles.search}>
        <TextInput
          style={styles.input}
          value={input}
          onChangeText={setInput}
          onSubmitEditing={search}
          accessibilityLabel="搜索音乐"
          placeholder="搜索音乐"
          placeholderTextColor="#90909b"
          returnKeyType="search"
        />
        <Pressable
          style={styles.searchButton}
          accessibilityRole="button"
          disabled={!source}
          onPress={search}
        >
          <Text style={styles.action}>搜索</Text>
        </Pressable>
      </View>
      <View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.sources}
        >
          {sources.map((item) => (
            <Pressable
              key={item.id}
              accessibilityRole="tab"
              accessibilityState={{selected: item.id === sourceId}}
              onPress={() => setSourceId(item.id)}
              style={[styles.source, item.id === sourceId && styles.selectedSource]}
            >
              <Text style={[styles.sourceText, item.id === sourceId && styles.action]}>
                {item.name}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>
      {playError && (
        <Text accessibilityLiveRegion="polite" style={styles.error}>
          {playError}
        </Text>
      )}
      <FlatList
        data={results.tracks}
        keyExtractor={(track) => JSON.stringify(track.ref)}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        renderItem={({item, index}) => (
          <Pressable
            style={styles.track}
            accessibilityRole="button"
            accessibilityLabel={`播放 ${item.title}`}
            disabled={playingId !== undefined}
            onPress={() => void play(item, index)}
          >
            <View style={styles.trackInfo}>
              <Text numberOfLines={1} style={styles.trackTitle}>
                {item.title}
              </Text>
              <Text numberOfLines={1} style={styles.trackSubtitle}>
                {[item.artists.join(' / '), item.album].filter(Boolean).join(' · ')}
              </Text>
            </View>
            {playingId === JSON.stringify(item.ref) && <ActivityIndicator color="#6652ce" />}
          </Pressable>
        )}
        ListEmptyComponent={
          !results.loading && !results.error ? (
            <Text style={styles.empty}>{source ? '暂无歌曲' : '暂无已启用音源'}</Text>
          ) : undefined
        }
        ListFooterComponent={
          <View style={styles.footer}>
            {results.loading && <ActivityIndicator color="#6652ce" />}
            {results.error && (
              <Text accessibilityLiveRegion="polite" style={styles.error}>
                {results.error}
              </Text>
            )}
            {!results.loading && source && (results.cursor !== undefined || results.error) && (
              <Pressable
                style={styles.more}
                accessibilityRole="button"
                onPress={() => void load(source, query, results.cursor)}
              >
                <Text style={styles.action}>{results.error ? '重试' : '加载更多'}</Text>
              </Pressable>
            )}
          </View>
        }
      />
    </View>
  );
}

export function apply(ctx: Context) {
  ctx.ui.registerPage({id: 'library', title: '音乐库', order: -100, component: Library});
}

const styles = StyleSheet.create({
  page: {flex: 1},
  search: {flexDirection: 'row', marginHorizontal: 20, marginTop: 18, marginBottom: 10, gap: 8},
  input: {
    flex: 1,
    minHeight: 46,
    paddingHorizontal: 14,
    borderRadius: 8,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e3e2e9',
    color: '#202026',
    fontSize: 15,
  },
  searchButton: {minWidth: 48, justifyContent: 'center', alignItems: 'center'},
  sources: {paddingHorizontal: 20, gap: 8, paddingBottom: 12},
  source: {minHeight: 42, paddingHorizontal: 14, borderRadius: 8, justifyContent: 'center'},
  selectedSource: {backgroundColor: '#eae6fa'},
  sourceText: {color: '#777782', fontSize: 14},
  action: {color: '#5542bc', fontSize: 14, fontWeight: '600'},
  list: {paddingHorizontal: 20},
  track: {
    minHeight: 72,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#e7e7ec',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  trackInfo: {flex: 1, gap: 6},
  trackTitle: {fontSize: 16, color: '#202026', fontWeight: '500'},
  trackSubtitle: {fontSize: 13, color: '#777782'},
  empty: {fontSize: 14, color: '#777782', paddingVertical: 24},
  error: {fontSize: 13, color: '#b42336', paddingHorizontal: 20, paddingVertical: 8},
  footer: {paddingVertical: 20},
  more: {minHeight: 48, alignItems: 'center', justifyContent: 'center'},
});

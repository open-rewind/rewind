// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useCallback, useEffect, useRef, useState, useSyncExternalStore} from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type {Context} from '@openrewind/core';
import type {Track} from '@openrewind/music';
import type {} from './index';

function usePlaylists(ctx: Context) {
  return useSyncExternalStore(
    useCallback((listener) => ctx.playlists.subscribe(listener), [ctx]),
    useCallback(() => ctx.playlists.snapshot(), [ctx]),
  );
}

function useOperation() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const busy = useRef(false);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const run = async (operation: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError(undefined);
    try {
      await operation();
    } catch (cause) {
      if (active.current) setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      busy.current = false;
      if (active.current) setPending(false);
    }
  };
  return {run, pending, error};
}

export function PlaylistsPage({ctx, params}: {ctx: Context; params?: unknown}) {
  const playlists = usePlaylists(ctx);
  const canPlay = useSyncExternalStore(
    useCallback((listener) => ctx.playlists.subscribe(listener), [ctx]),
    useCallback(() => ctx.playlists.canPlay(), [ctx]),
  );
  const [title, setTitle] = useState('');
  const [selectedId, setSelectedId] = useState<string>();
  const operation = useOperation();
  const selected = playlists.find((playlist) => playlist.id === selectedId);
  const create = () =>
    operation.run(async () => {
      await ctx.playlists.create(title);
      setTitle('');
    });
  const play = (index: number) =>
    operation.run(async () => {
      if (!selected) return;
      await ctx.playlists.play(selected.id, index);
    });
  const remove = () => {
    if (!selected) return;
    Alert.alert('删除歌单', `删除「${selected.title}」？`, [
      {text: '取消', style: 'cancel'},
      {
        text: '删除',
        style: 'destructive',
        onPress: () => void operation.run(() => ctx.playlists.remove(selected.id)),
      },
    ]);
  };
  return (
    <View style={styles.page}>
      {selected ? (
        <View style={styles.detailHeader}>
          <Pressable
            accessibilityRole="button"
            onPress={() => setSelectedId(undefined)}
            style={styles.smallButton}
          >
            <Text style={styles.action}>返回歌单</Text>
          </Pressable>
          <Text style={styles.heading} numberOfLines={1}>
            {selected.title}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`删除歌单 ${selected.title}`}
            disabled={operation.pending}
            onPress={remove}
            style={styles.smallButton}
          >
            <Text style={styles.remove}>删除</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.create}>
          <TextInput
            style={styles.input}
            autoFocus={params === 'create'}
            accessibilityLabel="歌单名称"
            placeholder="歌单名称"
            placeholderTextColor="#90909b"
            value={title}
            onChangeText={setTitle}
            returnKeyType="done"
            onSubmitEditing={() => void create()}
          />
          <Pressable
            style={styles.smallButton}
            disabled={operation.pending || !title.trim()}
            accessibilityRole="button"
            onPress={() => void create()}
          >
            <Text style={styles.action}>新建</Text>
          </Pressable>
        </View>
      )}
      {operation.pending && <ActivityIndicator color="#6652ce" />}
      {operation.error && (
        <Text accessibilityLiveRegion="polite" style={styles.error}>
          {operation.error}
        </Text>
      )}
      {selected ? (
        <FlatList<Track>
          data={selected.tracks}
          keyExtractor={(track) => JSON.stringify(track.ref)}
          contentContainerStyle={styles.list}
          ListEmptyComponent={<Text style={styles.empty}>歌单暂无歌曲</Text>}
          renderItem={({item, index}) => (
            <View style={styles.row}>
              <Pressable
                style={styles.rowMain}
                accessibilityRole="button"
                accessibilityLabel={`播放 ${item.title}`}
                disabled={operation.pending || !canPlay}
                onPress={() => void play(index)}
              >
                <Text numberOfLines={1} style={styles.trackTitle}>
                  {item.title}
                </Text>
                <Text numberOfLines={1} style={styles.subtitle}>
                  {item.artists.join(' / ')}
                </Text>
              </Pressable>
              <Pressable
                style={styles.smallButton}
                accessibilityRole="button"
                accessibilityLabel={`从歌单移除 ${item.title}`}
                disabled={operation.pending}
                onPress={() =>
                  void operation.run(() => ctx.playlists.removeTrack(selected.id, item))
                }
              >
                <Text style={styles.muted}>移除</Text>
              </Pressable>
            </View>
          )}
        />
      ) : (
        <FlatList
          data={playlists}
          keyExtractor={(playlist) => playlist.id}
          contentContainerStyle={styles.list}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={<Text style={styles.empty}>暂无歌单</Text>}
          renderItem={({item}) => (
            <Pressable
              style={styles.row}
              accessibilityRole="button"
              onPress={() => setSelectedId(item.id)}
            >
              <View style={styles.rowMain}>
                <Text style={styles.trackTitle}>{item.title}</Text>
                <Text style={styles.subtitle}>{item.tracks.length} 首</Text>
              </View>
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

export function AddToPlaylist({ctx}: {ctx: Context}) {
  const playlists = usePlaylists(ctx);
  const [expanded, setExpanded] = useState(false);
  const operation = useOperation();
  const playback = useSyncExternalStore(
    useCallback(
      (listener) => {
        const dispose = ctx.playback.subscribe(listener);
        return () => {
          void dispose();
        };
      },
      [ctx],
    ),
    useCallback(() => ctx.playback.snapshot(), [ctx]),
  );
  const track = playback.entry?.track;
  if (!track) return null;
  return (
    <View>
      <Pressable
        style={styles.addButton}
        accessibilityRole="button"
        accessibilityState={{expanded}}
        onPress={() => setExpanded((value) => !value)}
      >
        <Text style={styles.action}>加入歌单</Text>
      </Pressable>
      {expanded &&
        playlists.map((playlist) => {
          const included = playlist.tracks.some(
            (item) =>
              item.ref.sourceId === track.ref.sourceId && item.ref.trackId === track.ref.trackId,
          );
          return (
            <Pressable
              key={playlist.id}
              accessibilityRole="button"
              accessibilityLabel={`${playlist.title}${included ? '，已添加' : ''}`}
              style={styles.pickRow}
              disabled={included || operation.pending}
              onPress={() => void operation.run(() => ctx.playlists.add(playlist.id, track))}
            >
              <Text style={styles.trackTitle}>{playlist.title}</Text>
              {included && <Text style={styles.subtitle}>已添加</Text>}
            </Pressable>
          );
        })}
      {expanded && playlists.length === 0 && (
        <Pressable
          style={styles.pickRow}
          accessibilityRole="button"
          onPress={() => ctx.ui.navigate('playlists')}
        >
          <Text style={styles.action}>新建歌单</Text>
        </Pressable>
      )}
      {operation.pending && <ActivityIndicator color="#6652ce" />}
      {operation.error && (
        <Text accessibilityLiveRegion="polite" style={styles.error}>
          {operation.error}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: {flex: 1},
  create: {flexDirection: 'row', margin: 20, gap: 8},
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
  smallButton: {minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center'},
  detailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginHorizontal: 20,
    marginTop: 12,
  },
  heading: {flex: 1, color: '#202026', fontSize: 17, fontWeight: '600'},
  list: {paddingHorizontal: 20},
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#e7e7ec',
  },
  rowMain: {flex: 1, minHeight: 74, justifyContent: 'center', paddingVertical: 12, gap: 6},
  trackTitle: {fontSize: 16, color: '#202026', fontWeight: '500'},
  subtitle: {fontSize: 13, color: '#777782'},
  action: {fontSize: 14, color: '#5542bc', fontWeight: '600'},
  muted: {fontSize: 13, color: '#777782'},
  remove: {fontSize: 14, color: '#b42336'},
  empty: {fontSize: 14, color: '#777782', paddingVertical: 24},
  error: {fontSize: 13, color: '#b42336', paddingHorizontal: 20, paddingVertical: 8},
  addButton: {minHeight: 48, justifyContent: 'center'},
  pickRow: {
    minHeight: 48,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
});

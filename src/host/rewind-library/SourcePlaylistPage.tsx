// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useEffect, useState, useSyncExternalStore} from 'react';
import {ActivityIndicator, FlatList, Pressable, Text, View} from 'react-native';
import {z} from 'zod';
import type {PluginViewProps} from '@openrewind/core';
import type {Track} from '@openrewind/music';
import {ListItem} from '../shared/rewind-ui/components';
import {palette} from '../shared/rewind-ui/theme/constants';
import {errorMessage} from '../shared/rewind-ui/utils/types';
import {toast} from '../shared/rewind-ui/native/toast';
import {emitter} from '../shared/rewind-ui/events';

const route = z.object({
  sourceId: z.string(),
  playlist: z.object({id: z.string(), title: z.string()}),
});

export function SourcePlaylistPage({ctx, params}: PluginViewProps) {
  const {sourceId, playlist} = route.parse(params);
  const source = useSyncExternalStore(
    (listener) => {
      const stop = ctx.sources.subscribe(listener);
      return () => {
        void stop();
      };
    },
    () => ctx.sources.get(sourceId),
  );
  const [attempt, retry] = useState(0);
  useEffect(
    () =>
      emitter.addListener('SourcePlaylistChanged', (change) => {
        if (change.sourceId === sourceId && change.playlistId === playlist.id)
          retry((value) => value + 1);
      }).remove,
    [sourceId, playlist.id],
  );
  const [result, setResult] = useState<
    {source: typeof source; tracks: readonly Track[]; error?: string} | undefined
  >();
  useEffect(() => {
    const provider = source?.playlists;
    if (!provider) return;
    const request = new AbortController();
    setResult(undefined);
    void provider.tracks(playlist.id, {signal: request.signal}).then(
      (tracks) => {
        if (!request.signal.aborted) setResult({source, tracks});
      },
      (error: unknown) => {
        if (!request.signal.aborted) setResult({source, tracks: [], error: errorMessage(error)});
      },
    );
    return () => request.abort();
  }, [attempt, playlist.id, source]);
  if (!source?.playlists) return <Text style={{color: palette.text, padding: 20}}>音源不可用</Text>;
  if (!result || result.source !== source) return <ActivityIndicator style={{margin: 20}} />;
  if (result.error)
    return (
      <View style={{padding: 20, gap: 12}}>
        <Text accessibilityRole="alert" style={{color: palette.danger}}>
          {result.error}
        </Text>
        <Pressable accessibilityRole="button" onPress={() => retry((value) => value + 1)}>
          <Text style={{color: palette.accent, paddingVertical: 12}}>重试</Text>
        </Pressable>
      </View>
    );
  return (
    <FlatList
      data={result.tracks}
      keyExtractor={(track, index) =>
        JSON.stringify([track.ref.sourceId, track.ref.trackId, index])
      }
      ListHeaderComponent={
        <Text accessibilityRole="header" style={{fontSize: 20, color: palette.text, padding: 20}}>
          {playlist.title}
        </Text>
      }
      ListEmptyComponent={<Text style={{color: palette.secondaryText, padding: 20}}>暂无歌曲</Text>}
      renderItem={({item, index}) => (
        <ListItem
          title={item.title}
          subtitle={item.artists.join(' / ')}
          img={item.artwork}
          onPress={() => {
            ctx.queue.replace(result.tracks, index);
            void ctx.playback.play().catch((error) => toast(errorMessage(error)));
          }}
        />
      )}
    />
  );
}

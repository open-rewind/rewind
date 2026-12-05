// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useEffect, useMemo, useState, useSyncExternalStore} from 'react';
import {ActivityIndicator, FlatList, Pressable, Text, View} from 'react-native';
import {z} from 'zod';
import type {Context, PluginViewProps} from '@openrewind/core';
import type {Track} from '@openrewind/music';
import {PageContainer} from '../shared/rewind-ui/components';
import MediaRow from '../shared/rewind-ui/components/MediaRow';
import {fromTrack} from '../shared/catalog-ui/services/cordisTracks';
import {showTrackDetails} from '../shared/rewind-ui/modals/commands';
import {palette} from '../shared/rewind-ui/theme/constants';
import {errorMessage} from '../shared/rewind-ui/utils/types';
import {toast} from '../shared/rewind-ui/native/toast';
import {emitter} from '../shared/rewind-ui/events';
import {sourceIds} from '../shared/catalog-ui/services/sourceIds';
import CollectionFavorite from './CollectionFavorite';

const route = z.object({
  sourceId: z.string(),
  playlist: z.object({id: z.string(), title: z.string()}),
});
const entity = z.object({
  sourceId: z.string(),
  id: z.string(),
  title: z.string(),
  kind: z.enum(['artist', 'album']),
});

export function SourcePlaylistPage({ctx, params}: PluginViewProps) {
  const {sourceId, playlist} = route.parse(params);
  return (
    <SourceTracksPage
      ctx={ctx}
      sourceId={sourceId}
      kind="playlist"
      id={playlist.id}
      title={playlist.title}
    />
  );
}
export function SourceEntityPage({ctx, params}: PluginViewProps) {
  return <SourceTracksPage ctx={ctx} {...entity.parse(params)} />;
}
function SourceTracksPage({
  ctx,
  sourceId,
  kind,
  id,
  title,
}: {
  ctx: Context;
  sourceId: string;
  kind: 'artist' | 'album' | 'playlist';
  id: string;
  title: string;
}) {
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
  useEffect(() => {
    if (kind !== 'playlist') {
      if (sourceId === sourceIds.local)
        return emitter.addListener('DeleteFromLocal', () => retry((value) => value + 1)).remove;
      return;
    }
    return emitter.addListener('SourcePlaylistChanged', (change) => {
      if (change.sourceId === sourceId && change.playlistId === id) retry((value) => value + 1);
    }).remove;
  }, [sourceId, id, kind]);
  const load = useMemo(() => {
    if (kind === 'playlist') {
      const playlists = source?.playlists;
      if (playlists) return (signal: AbortSignal) => playlists.tracks(id, {signal});
    } else if (source?.entityTracks) {
      const read = source.entityTracks;
      return (signal: AbortSignal) => read(kind, id, {signal});
    }
  }, [source, kind, id]);
  const [result, setResult] = useState<
    {load: typeof load; tracks: readonly Track[]; error?: string} | undefined
  >();
  useEffect(() => {
    if (!load) return;
    const request = new AbortController();
    setResult(undefined);
    void load(request.signal).then(
      (tracks) => {
        if (!request.signal.aborted) setResult({load, tracks});
      },
      (error: unknown) => {
        if (!request.signal.aborted) setResult({load, tracks: [], error: errorMessage(error)});
      },
    );
    return () => request.abort();
  }, [attempt, load]);
  return (
    <PageContainer title={title} largeTitle goBack={() => void ctx.ui.back()}>
      {!load ? (
        <Text style={{color: palette.text, padding: 20}}>音源不可用</Text>
      ) : !result || result.load !== load ? (
        <ActivityIndicator style={{margin: 20}} />
      ) : result.error ? (
        <View style={{padding: 20, gap: 12}}>
          <Text accessibilityRole="alert" style={{color: palette.danger}}>
            {result.error}
          </Text>
          <Pressable accessibilityRole="button" onPress={() => retry((value) => value + 1)}>
            <Text style={{color: palette.accent, paddingVertical: 12}}>重试</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={result.tracks}
          keyExtractor={(track, index) =>
            JSON.stringify([track.ref.sourceId, track.ref.trackId, index])
          }
          contentContainerStyle={{paddingHorizontal: 20, paddingBottom: 20}}
          ListHeaderComponent={
            kind === 'artist' ? (
              <View style={{alignItems: 'flex-start', paddingBottom: 8}}>
                <CollectionFavorite ctx={ctx} item={{kind, sourceId, id, title}} />
              </View>
            ) : undefined
          }
          ListEmptyComponent={
            <Text style={{color: palette.secondaryText, padding: 20}}>暂无歌曲</Text>
          }
          renderItem={({item, index}) => (
            <MediaRow
              title={item.title}
              subtitle={item.artists.join(' / ')}
              artwork={item.artwork}
              moreLabel={'更多操作 · ' + item.title}
              onMorePress={() => {
                const song = fromTrack(item);
                showTrackDetails({song, api: song.api});
              }}
              onPress={() => {
                ctx.queue.replace(result.tracks, index);
                void ctx.playback.play().catch((error) => toast(errorMessage(error)));
              }}
            />
          )}
        />
      )}
    </PageContainer>
  );
}

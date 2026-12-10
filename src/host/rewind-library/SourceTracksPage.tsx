// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useEffect, useMemo, useState, useSyncExternalStore} from 'react';
import {ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View} from 'react-native';
import {z} from 'zod';
import type {Context, PluginViewProps} from '@openrewind/core';
import type {CatalogPageTarget, Track, UserRoute} from '@openrewind/music';
import {Icon, PageContainer} from '../shared/rewind-ui/components';
import MediaRow from '../shared/rewind-ui/components/MediaRow';
import {fromTrack} from '../shared/catalog-ui/services/cordisTracks';
import {showTrackDetails} from '../shared/rewind-ui/modals/commands';
import {errorMessage} from '../shared/rewind-ui/utils/types';
import {toast} from '../shared/rewind-ui/native/toast';
import {emitter} from '../shared/rewind-ui/events';
import {sourceIds} from '../shared/catalog-ui/services/sourceIds';
import CollectionFavorite from './CollectionFavorite';
import {getContext} from '../shared/rewind-ui/runtime';
import type {ScreenProps} from '../shared/rewind-ui/navigation/types';
import {CollectionOverview, useCollectionArtwork} from '../shared/catalog-ui/CollectionHeader';
import OverflowMenu from '../shared/rewind-ui/features/tracks/OverflowMenu';
import locales from '../shared/rewind-ui/locales';

const entity = z.object({
  sourceId: z.string(),
  id: z.string(),
  title: z.string(),
  kind: z.enum(['artist', 'album']),
});

export function SourcePlaylistPage({route, navigation}: ScreenProps<'PlaylistPage'>) {
  return (
    <SourceTracksPage
      ctx={getContext()}
      {...route.params}
      kind="playlist"
      goBack={navigation.goBack}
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
  artwork,
  management,
  creator,
  goBack,
}: {
  ctx: Context;
  sourceId: string;
  kind: 'artist' | 'album' | 'playlist';
  id: string;
  title: string;
  artwork?: string;
  management?: CatalogPageTarget;
  creator?: UserRoute;
  goBack?(): void;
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
  const library =
    kind === 'playlist' && sourceId === sourceIds.local ? ctx.get('playlists') : undefined;
  const local = useSyncExternalStore(
    (listener) => {
      const stop = library?.subscribe(listener);
      return () => void stop?.();
    },
    () => library?.snapshot().find((item) => item.id === id),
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
      if (local) return async () => local.tracks;
      const playlists = source?.playlists;
      if (playlists) return (signal: AbortSignal) => playlists.tracks(id, {signal});
    } else if (source?.entityTracks) {
      const read = source.entityTracks;
      return (signal: AbortSignal) => read(kind, id, {signal});
    }
  }, [source, kind, id, local]);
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
  const tracks = result?.load === load ? result?.tracks : undefined;
  const cover =
    kind === 'playlist'
      ? local?.artwork || artwork || tracks?.find((track) => track.artwork)?.artwork
      : undefined;
  const artworkColors = useCollectionArtwork(cover);
  const colors = artworkColors.controls;
  const play = (mode: 'list' | 'random', index: number) => {
    if (!tracks?.length) return;
    ctx.queue.replace(tracks, index, {shuffle: mode === 'random', contextTitle: title});
    void ctx.playback.play().catch((error) => toast(errorMessage(error)));
  };
  return (
    <PageContainer
      title={kind === 'playlist' ? locales.LIBRARY_PLAYLISTS : title}
      largeTitle={kind !== 'playlist'}
      headerStyle={
        kind === 'playlist' ? {backgroundColor: artworkColors.top, borderBottomWidth: 0} : undefined
      }
      goBack={goBack ?? (() => void ctx.ui.back())}
      rightIcon={
        management
          ? () => (
              <OverflowMenu
                followed={false}
                extra={{
                  title: '管理歌单',
                  icon: 'playlist-music',
                  run: () => ctx.ui.navigate(management.id, management.params),
                }}
              />
            )
          : undefined
      }
    >
      {!load ? (
        <Text style={{color: colors.text, padding: 20}}>音源不可用</Text>
      ) : !result || result.load !== load ? (
        <ActivityIndicator style={{margin: 20}} />
      ) : result.error ? (
        <View style={{padding: 20, gap: 12}}>
          <Text accessibilityRole="alert" style={{color: colors.danger}}>
            {result.error}
          </Text>
          <Pressable accessibilityRole="button" onPress={() => retry((value) => value + 1)}>
            <Text style={{color: colors.accent, paddingVertical: 12}}>重试</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={result.tracks}
          keyExtractor={(track, index) =>
            JSON.stringify([track.ref.sourceId, track.ref.trackId, index])
          }
          contentContainerStyle={styles.list}
          ListHeaderComponent={
            kind === 'playlist' ? (
              <CollectionOverview
                colors={artworkColors}
                title={local?.title ?? title}
                byline={
                  creator?.title ? (
                    <Pressable
                      accessibilityRole="button"
                      style={styles.byline}
                      onPress={() => ctx.rewindUi.navigate('UserPage', creator)}
                    >
                      <Text style={{color: colors.text}}>{creator.title}</Text>
                      <Icon name="chevron-right" size={16} color={colors.secondaryText} />
                    </Pressable>
                  ) : undefined
                }
                artwork={cover}
                subtitle={[
                  local ? '回听' : source?.name,
                  result.tracks.length + ' ' + locales.SONG_COUNT,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              >
                {result.tracks.length > 0 && (
                  <View style={styles.controls}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={locales.PLAY}
                      style={[styles.button, styles.primary, {backgroundColor: colors.accent}]}
                      onPress={() => play('list', 0)}
                    >
                      <Icon name="play" size={22} color={colors.onAccent} />
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="随机播放歌单"
                      style={[styles.button, {backgroundColor: colors.bar}]}
                      onPress={() =>
                        play('random', Math.floor(Math.random() * result.tracks.length))
                      }
                    >
                      <Icon name="shuffle" size={22} />
                    </Pressable>
                  </View>
                )}
              </CollectionOverview>
            ) : kind === 'artist' ? (
              <View style={[styles.row, {alignItems: 'flex-start', paddingBottom: 8}]}>
                <CollectionFavorite ctx={ctx} item={{kind, sourceId, id, title}} />
              </View>
            ) : undefined
          }
          ListEmptyComponent={
            <Text style={{color: colors.secondaryText, padding: 20}}>暂无歌曲</Text>
          }
          renderItem={({item, index}) => (
            <View style={styles.row}>
              <MediaRow
                title={item.title}
                subtitle={[
                  item.artists.join(' / '),
                  local && ctx.sources.get(item.ref.sourceId)?.name,
                ]
                  .filter(Boolean)
                  .join(' · ')}
                artwork={item.artwork}
                moreLabel={'更多操作 · ' + item.title}
                onMorePress={() => {
                  const song = fromTrack(item);
                  showTrackDetails({song, api: song.api});
                }}
                onPress={() => play('list', index)}
              />
            </View>
          )}
        />
      )}
    </PageContainer>
  );
}

const styles = StyleSheet.create({
  list: {paddingBottom: 20},
  row: {paddingHorizontal: 20},
  controls: {flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 4},
  byline: {minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 4},
  button: {
    minWidth: 48,
    minHeight: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primary: {minWidth: 76},
});

// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useEffect, useMemo, useState, useSyncExternalStore} from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Linking,
  Pressable,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {z} from 'zod';
import type {Context, PluginViewProps} from '@openrewind/core';
import type {PlaylistRoute, Track} from '@openrewind/music';
import {Icon, PageContainer} from '../shared/rewind-ui/components';
import ActionMenu from '../shared/rewind-ui/components/ActionMenu';
import MediaRow from '../shared/rewind-ui/components/MediaRow';
import {fromTrack} from '../shared/catalog-ui/services/cordisTracks';
import {collectTracks, showTrackDetails} from '../shared/rewind-ui/modals/commands';
import {errorMessage} from '../shared/rewind-ui/utils/types';
import {emitter} from '../shared/rewind-ui/events';
import {sourceIds} from '../shared/catalog-ui/services/sourceIds';
import {getContext} from '../shared/rewind-ui/runtime';
import type {ScreenProps} from '../shared/rewind-ui/navigation/types';
import {
  CollectionOverview,
  CollectionTransport,
  useCollectionArtwork,
} from '../shared/catalog-ui/CollectionHeader';
import {CollectionDownload} from '../shared/catalog-ui/album/AlbumDownload';
import {allFavoritesSourceId, readAllFavorites} from './AllFavorites';
import CollectionFavorite from './CollectionFavorite';
import {trackKey} from '../music-library';
import {useOptionalService} from '../shared/rewind-ui/useOptionalService';
import time from '../shared/rewind-ui/utils/timeFormatter';

const entity = z.object({
  sourceId: z.string(),
  id: z.string(),
  title: z.string(),
  kind: z.enum(['artist', 'album']),
});
const empty: readonly Track[] = [];
const noEvents = () => () => {};

export function SourcePlaylistPage({route, navigation}: ScreenProps<'PlaylistPage'>) {
  return (
    <CollectionPage
      key={JSON.stringify([route.params.sourceId, route.params.id])}
      ctx={getContext()}
      {...route.params}
      kind="playlist"
      goBack={navigation.goBack}
    />
  );
}

export function SourceEntityPage({ctx, params}: PluginViewProps) {
  return <CollectionPage ctx={ctx} {...entity.parse(params)} />;
}

function CollectionPage({
  ctx,
  sourceId,
  kind,
  id,
  title,
  artwork,
  creator,
  writable,
  webUrl,
  goBack = () => void ctx.ui.back(),
}: PlaylistRoute & {ctx: Context; kind: 'artist' | 'album' | 'playlist'; goBack?(): void}) {
  const all = sourceId === allFavoritesSourceId;
  const source = useSyncExternalStore(
    (listener) => ctx.sources.subscribe(listener),
    () => ctx.sources.get(sourceId),
  );
  const current = useSyncExternalStore(
    (listener) => ctx.playback.subscribe(listener),
    () => {
      const playback = ctx.playback.snapshot();
      return playback.entry
        ? JSON.stringify([trackKey(playback.entry.track.ref), playback.status === 'playing'])
        : '';
    },
  );
  const [currentTrack, isPlaying] = current ? (JSON.parse(current) as [string, boolean]) : [];
  const playlists = useOptionalService(ctx, 'playlists');
  const offline = useOptionalService(ctx, 'offlineMusic');
  const local = useSyncExternalStore(
    (listener) =>
      kind === 'playlist' && sourceId === sourceIds.local && playlists
        ? playlists.subscribe(listener)
        : noEvents(),
    () =>
      kind === 'playlist' && sourceId === sourceIds.local
        ? playlists?.snapshot().find((item) => item.id === id)
        : undefined,
  );
  const [attempt, retry] = useState(0);
  const refresh = () => retry((value) => value + 1);
  useEffect(() => {
    if (all) {
      const change = emitter.addListener('FavoriteChanged', refresh);
      const stop = ctx.musicLibrary.subscribe(refresh);
      return () => {
        change.remove();
        stop();
      };
    }
    const change = emitter.addListener('SourcePlaylistChanged', (event) => {
      if (event.sourceId === sourceId && event.playlistId === id) refresh();
    });
    const deleted = emitter.addListener('DeleteFromLocal', () => {
      if (sourceId === sourceIds.local) refresh();
    });
    return () => {
      change.remove();
      deleted.remove();
    };
  }, [all, ctx, sourceId, id]);
  const load = useMemo(() => {
    if (all) return (signal: AbortSignal) => readAllFavorites(ctx, signal);
    if (kind === 'playlist' && source?.playlists)
      return (signal: AbortSignal) => source.playlists!.tracks(id, {signal});
    if (kind !== 'playlist' && source?.entityTracks)
      return (signal: AbortSignal) => source.entityTracks!(kind, id, {signal});
  }, [all, ctx, source, kind, id]);
  const [result, setResult] = useState<{
    load: typeof load;
    tracks?: readonly Track[];
    error?: string;
  }>();
  const [filterOpen, setFilterOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<'default' | 'title' | 'artist'>('default');
  const [selecting, setSelecting] = useState(false);
  const [selection, setSelection] = useState<ReadonlySet<string>>(new Set());
  const tracks = local?.tracks ?? (result?.load === load ? result?.tracks : undefined) ?? empty;
  const titleText = local?.title ?? title;
  const cover = local?.artwork || artwork || tracks.find((track) => track.artwork)?.artwork;
  const artworkColors = useCollectionArtwork(cover);
  const colors = artworkColors.controls;
  useEffect(() => {
    if (!load || local) return;
    const request = new AbortController();
    setResult(undefined);
    void load(request.signal).then(
      (tracks) => {
        if (!request.signal.aborted) setResult({load, tracks});
      },
      (error) => {
        if (!request.signal.aborted) setResult({load, error: errorMessage(error)});
      },
    );
    return () => request.abort();
  }, [attempt, load, local]);

  const term = filterOpen ? query.trim().toLocaleLowerCase() : '';
  const visible = tracks.filter(
    (track) =>
      !term ||
      [track.title, ...track.artists, track.album ?? ''].some((text) =>
        text.toLocaleLowerCase().includes(term),
      ),
  );
  if (sort !== 'default')
    visible.sort((a, b) =>
      (sort === 'title' ? a.title : (a.artists[0] ?? '')).localeCompare(
        sort === 'title' ? b.title : (b.artists[0] ?? ''),
        'zh-CN',
      ),
    );
  const play = (index: number, shuffle = false) => {
    if (!visible.length) return;
    ctx.queue.replace(visible, index, {shuffle, contextTitle: titleText});
    void ctx.playback.play().catch(ctx.rewindUi.reportError);
  };
  const remoteRemove = writable ? source?.playlists?.remove : undefined;
  const editable = !!local || !!remoteRemove;
  async function remove(items: readonly Track[]) {
    if (local && playlists) await playlists.removeTrack(id, items);
    else if (remoteRemove) {
      await remoteRemove(
        id,
        items.map((item) => item.ref),
        {signal: new AbortController().signal},
      );
      emitter.emit('SourcePlaylistChanged', {sourceId, playlistId: id});
    }
    setSelection(new Set());
  }
  const chosen = visible.filter((item) => selection.has(trackKey(item.ref)));
  const editSelection = () => {
    setSelecting(!selecting);
    setSelection(new Set());
  };
  const total = tracks.reduce((sum, track) => sum + (track.durationMs ?? 0), 0);
  const mixed = new Set(tracks.map((track) => track.ref.sourceId)).size > 1;
  return (
    <PageContainer
      title={titleText}
      goBack={goBack}
      headerStyle={{backgroundColor: artworkColors.top, borderBottomWidth: 0}}
      rightIcon={() => (
        <View style={styles.actions}>
          {kind === 'playlist' && !local && !all && (
            <CollectionFavorite
              ctx={ctx}
              source={source}
              item={{kind, sourceId, id, title: titleText, artwork: cover}}
            />
          )}
          {!!tracks.length && offline && (
            <CollectionDownload
              ctx={ctx}
              tracks={tracks}
              sourceId={sourceId}
              collectionId={'playlist:' + id}
              downloadLabel="下载歌单"
            />
          )}
          <ActionMenu
            label="歌单操作"
            actions={[
              {
                title: filterOpen ? '收起筛选' : '筛选曲目',
                icon: 'magnify',
                run: () => setFilterOpen(!filterOpen),
              },
              {
                title: selecting ? '退出多选' : '多选',
                icon: 'checkbox-multiple-marked-outline',
                run: editSelection,
              },
              {
                title: '原始顺序',
                icon: 'sort-variant',
                selected: sort === 'default',
                run: () => setSort('default'),
              },
              {
                title: '按标题排序',
                icon: 'sort-alphabetical-ascending',
                selected: sort === 'title',
                run: () => setSort('title'),
              },
              {
                title: '按艺人排序',
                icon: 'account-music',
                selected: sort === 'artist',
                run: () => setSort('artist'),
              },
              ...(webUrl
                ? [
                    {
                      title: '打开原平台',
                      icon: 'open-in-new',
                      run: () => void Linking.openURL(webUrl).catch(ctx.rewindUi.reportError),
                    },
                    {
                      title: '分享链接',
                      icon: 'share-variant-outline',
                      run: () =>
                        void Share.share({message: webUrl}).catch(ctx.rewindUi.reportError),
                    },
                  ]
                : []),
            ]}
          >
            <Icon name="dots-vertical" size={22} />
          </ActionMenu>
        </View>
      )}
    >
      <FlatList
        data={visible}
        keyboardShouldPersistTaps="handled"
        keyExtractor={(track, index) => trackKey(track.ref) + '/' + index}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <>
            <CollectionOverview
              colors={artworkColors}
              title={titleText}
              artwork={cover}
              byline={
                creator?.title ? (
                  <Pressable
                    accessibilityRole="button"
                    style={styles.byline}
                    onPress={() => ctx.rewindUi.navigate('UserPage', creator)}
                  >
                    <Text style={{color: colors.text}}>{creator.title}</Text>
                    <Icon name="chevron-right" size={17} color={colors.secondaryText} />
                  </Pressable>
                ) : undefined
              }
              subtitle={[
                local || all ? '回听' : source?.name,
                tracks.length + ' 首',
                total ? time.parseTime(total / 1000) : undefined,
              ]
                .filter(Boolean)
                .join(' · ')}
            >
              {!!visible.length && (
                <CollectionTransport
                  play={() => play(0)}
                  shuffle={() => play(Math.floor(Math.random() * visible.length), true)}
                />
              )}
            </CollectionOverview>
            {filterOpen && (
              <TextInput
                autoFocus
                accessibilityLabel="筛选歌单曲目"
                placeholder="筛选歌单曲目"
                value={query}
                onChangeText={setQuery}
                placeholderTextColor={colors.secondaryText}
                style={[styles.field, {color: colors.text, backgroundColor: colors.bar}]}
              />
            )}
            {selecting && (
              <View style={styles.selection}>
                <Text style={{color: colors.text}}>已选择 {chosen.length}</Text>
                <Pressable
                  accessibilityRole="button"
                  style={styles.smallButton}
                  disabled={!chosen.length}
                  onPress={() => collectTracks({tracks: chosen})}
                >
                  <Text style={{color: colors.accent}}>加入歌单</Text>
                </Pressable>
                {editable && (
                  <Pressable
                    accessibilityRole="button"
                    style={styles.smallButton}
                    disabled={!chosen.length}
                    onPress={() => {
                      Alert.alert('移出所选曲目', undefined, [
                        {text: '取消', style: 'cancel'},
                        {
                          text: '移出',
                          style: 'destructive',
                          onPress: () => void remove(chosen).catch(ctx.rewindUi.reportError),
                        },
                      ]);
                    }}
                  >
                    <Text style={{color: colors.danger}}>移出</Text>
                  </Pressable>
                )}
              </View>
            )}
          </>
        }
        ListEmptyComponent={
          result?.error ? (
            <Pressable accessibilityRole="button" style={styles.empty} onPress={refresh}>
              <Text accessibilityRole="alert" style={{color: colors.danger}}>
                {result.error} · 重试
              </Text>
            </Pressable>
          ) : !local && load && result?.load !== load ? (
            <ActivityIndicator color={colors.accent} style={styles.empty} />
          ) : (
            <Text style={[styles.empty, {color: colors.secondaryText}]}>
              {local || load ? (term ? '没有匹配的曲目' : '暂无曲目') : '音源不可用'}
            </Text>
          )
        }
        renderItem={({item, index}) => {
          const key = trackKey(item.ref);
          const song = fromTrack(item);
          const reorder = local && playlists && selecting && !term && sort === 'default';
          return (
            <View style={styles.row}>
              <MediaRow
                title={item.title}
                subtitle={[
                  item.artists.join(' / '),
                  mixed && ctx.sources.get(item.ref.sourceId)?.name,
                ]
                  .filter(Boolean)
                  .join(' · ')}
                duration={item.durationMs ? time.parseTime(item.durationMs / 1000) : undefined}
                artwork={item.artwork}
                playing={currentTrack === key ? isPlaying : undefined}
                trailing={
                  selecting
                    ? {
                        label: selection.has(key) ? '已选中' : '未选中',
                        content: (
                          <Icon
                            name={selection.has(key) ? 'checkbox-marked' : 'checkbox-blank-outline'}
                            color={colors.accent}
                          />
                        ),
                      }
                    : undefined
                }
                onPress={() => {
                  if (!selecting) return play(index);
                  setSelection((previous) => {
                    const next = new Set(previous);
                    if (!next.delete(key)) next.add(key);
                    return next;
                  });
                }}
                onMorePress={
                  selecting
                    ? undefined
                    : () =>
                        showTrackDetails({
                          song,
                          removeFromPlaylist: editable ? () => remove([item]) : undefined,
                          replaceInPlaylist:
                            local && playlists
                              ? (next) => playlists.replaceTrack(id, item.ref, next)
                              : undefined,
                        })
                }
              />
              {!!reorder && (
                <View style={styles.actions}>
                  {([-1, 1] as const).map((offset) => (
                    <Pressable
                      key={offset}
                      accessibilityRole="button"
                      accessibilityLabel={offset < 0 ? '上移' : '下移'}
                      style={styles.smallButton}
                      onPress={() =>
                        void playlists
                          .moveTrack(id, item.ref, offset)
                          .catch(ctx.rewindUi.reportError)
                      }
                    >
                      <Icon name={offset < 0 ? 'arrow-up' : 'arrow-down'} size={18} />
                    </Pressable>
                  ))}
                </View>
              )}
            </View>
          );
        }}
      />
    </PageContainer>
  );
}

const styles = StyleSheet.create({
  list: {paddingBottom: 24},
  actions: {flexDirection: 'row', alignItems: 'center'},
  row: {paddingHorizontal: 20},
  byline: {minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 4},
  field: {
    minHeight: 44,
    marginHorizontal: 20,
    marginVertical: 8,
    borderRadius: 999,
    paddingHorizontal: 16,
  },
  selection: {
    minHeight: 48,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  smallButton: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: {padding: 24, textAlign: 'center', alignItems: 'center'},
});

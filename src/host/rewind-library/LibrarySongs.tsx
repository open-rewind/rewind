// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useCallback, useMemo, useState, useSyncExternalStore} from 'react';
import {FlatList} from 'react-native';
import type {HistoryEntry, MusicAccount, Track} from '@openrewind/music';
import {getContext} from '../shared/rewind-ui/runtime';
import {PageContainer} from '../shared/rewind-ui/components';
import EmptyState from '../shared/rewind-ui/components/EmptyState';
import MediaRow from '../shared/rewind-ui/components/MediaRow';
import PagedMediaList, {
  type MediaResult,
  type MediaResultSource,
} from '../shared/rewind-ui/components/PagedMediaList';
import type {ScreenProps} from '../shared/rewind-ui/navigation/types';
import {showTrackDetails} from '../shared/rewind-ui/modals/commands';
import {fromTrack} from '../shared/catalog-ui/services/cordisTracks';
import {emitter} from '../shared/rewind-ui/events';
import {trackKey} from '../music-library';
import locales from '../shared/rewind-ui/locales';
import SourceFilterBar from './SourceFilterBar';
import {rewindSource} from '../shared/catalog-ui/services/sourceIds';
import {downloadSourceName, useLibrarySources} from './useLibrarySources';
import {albumFavoritesFor} from '../shared/catalog-ui/album/albumFavoriteState';

export const categoryLabels = {
  artists: locales.LIBRARY_ARTISTS,
  albums: locales.LIBRARY_ALBUMS,
  downloads: locales.LIBRARY_DOWNLOADS,
  liked: locales.LIBRARY_SONGS,
};
export type LibraryCategory = keyof typeof categoryLabels;

function details(track: Track) {
  const song = fromTrack(track);
  showTrackDetails({song, api: song.api});
}

type Sort = 'added' | 'title' | 'recent';

export function Downloads({
  sourceId,
  query = '',
  sort = 'added',
}: {
  sourceId: string;
  query?: string;
  sort?: Sort;
}) {
  const ctx = getContext();
  const entries = useSyncExternalStore(ctx.musicLibrary.subscribe, ctx.musicLibrary.snapshot);
  const recent = new Map(
    ctx
      .get('history')
      ?.snapshot()
      .map(({track, playedAt}) => [trackKey(track.ref), playedAt]),
  );
  const tracks = entries
    .filter(
      ({track, offlineFile}) =>
        offlineFile &&
        (!sourceId || track.ref.sourceId === sourceId) &&
        [track.title, ...track.artists, track.album ?? ''].some((text) =>
          text.toLocaleLowerCase().includes(query),
        ),
    )
    .sort((a, b) =>
      sort === 'title'
        ? a.track.title.localeCompare(b.track.title, 'zh-CN')
        : sort === 'recent'
          ? (recent.get(trackKey(b.track.ref)) ?? 0) - (recent.get(trackKey(a.track.ref)) ?? 0)
          : (b.addedAt ?? 0) - (a.addedAt ?? 0),
    )
    .map((item) => item.track);
  return (
    <FlatList
      key={sourceId}
      contentContainerStyle={{paddingHorizontal: 20}}
      data={tracks}
      ListEmptyComponent={
        <EmptyState
          icon="arrow-down"
          title={query ? '没有匹配的下载' : '暂无离线曲目'}
          description={
            query ? '尝试更换筛选关键词。' : '在专辑、歌单或歌曲菜单中下载后，可在此离线管理。'
          }
        />
      }
      keyExtractor={(item) => trackKey(item.ref)}
      renderItem={({item, index}) => {
        const id = item.ref.sourceId;
        const name =
          id === rewindSource.id
            ? rewindSource.name
            : (ctx.sources.get(id)?.name ?? downloadSourceName(id));
        return (
          <MediaRow
            title={item.title}
            subtitle={[item.artists.join(' / '), !sourceId && name].filter(Boolean).join(' · ')}
            artwork={item.artwork}
            onMorePress={() => details(item)}
            onPress={() => {
              ctx.queue.replace(tracks, index);
              void ctx.playback.play().catch(ctx.rewindUi.reportError);
            }}
          />
        );
      }}
    />
  );
}

function useCollectionSources(category: Exclude<LibraryCategory, 'downloads'>, selection: string) {
  const ctx = getContext();
  const sources = useSyncExternalStore(
    (notify) => ctx.sources.subscribe(notify),
    () => ctx.sources.list(),
  );
  const accounts = useSyncExternalStore(
    (notify) => ctx.catalogAccounts.subscribe(notify),
    () => ctx.catalogAccounts.list(),
  );
  const subscribe = useCallback(
    (notify: () => void) => {
      const stops = accounts.map((account) => account.subscribe(notify));
      return () => stops.forEach((stop) => stop());
    },
    [accounts],
  );
  const owner = (account: MusicAccount) => account.snapshot().loginProfile?.userId;
  const identities = useSyncExternalStore(subscribe, () => JSON.stringify(accounts.map(owner)));
  const library = ctx.musicLibrary;
  const saved = ctx.get('libraryCollections');
  const rewind = useMemo<MediaResultSource>(
    () => ({
      ...rewindSource,
      subscribe: (notify) =>
        category === 'liked' ? library.subscribe(notify) : (saved?.subscribe(notify) ?? (() => {})),
      async read() {
        if (category === 'liked') {
          const tracks = library
            .snapshot()
            .filter(({liked}) => liked)
            .map(({track}) => track);
          return {
            items: tracks.map((track, index): MediaResult => ({
              id: trackKey(track.ref),
              identity: trackKey(track.ref),
              title: track.title,
              subtitle: track.artists.join(' / '),
              artwork: track.artwork,
              onMorePress: () => details(track),
              onPress: () => {
                ctx.queue.replace(tracks, index);
                void ctx.playback.play().catch(ctx.rewindUi.reportError);
              },
            })),
          };
        }
        const kind = category === 'albums' ? 'album' : 'artist';
        return {
          items: (saved?.snapshot() ?? [])
            .filter((item) => item.kind === kind)
            .map((item): MediaResult => {
              const {sourceId, id, title, artwork, byline} = item;
              return {
                id: JSON.stringify([sourceId, id]),
                identity: JSON.stringify([sourceId, id]),
                title,
                artwork,
                subtitle: byline,
                round: kind === 'artist',
                onPress: () => {
                  if (kind === 'album')
                    ctx.rewindUi.navigate('AlbumPage', {sourceId, id, title, artwork});
                  else if (ctx.sources.get(sourceId)?.artistDetails)
                    ctx.rewindUi.navigate('ArtistPage', {sourceId, id, title, artwork});
                  else ctx.ui.navigate('source-entity', {sourceId, kind, id, title});
                },
              };
            }),
        };
      },
    }),
    [category, ctx, library, saved],
  );
  const feeds = useMemo(
    () =>
      sources.flatMap((source): MediaResultSource[] => {
        const account = accounts.find((entry) => entry.id === source.id);
        const accountId = account && owner(account);
        const login =
          account && accountId == null ? () => ctx.ui.navigate(account.page) : undefined;
        const base = {id: source.id, name: source.name, login};
        if (category === 'liked') {
          const favorites = source.favorites;
          if (!account || !favorites) return [];
          const tracks = new Map<string, Track>();
          return [
            {
              ...base,
              subscribe: (refresh) =>
                emitter.addListener('FavoriteChanged', (event) => {
                  if (event.sourceId === source.id && event.accountId === String(accountId))
                    refresh();
                }).remove,
              async read(offset, signal) {
                const page = await favorites.list({offset, signal, accountId: String(accountId)});
                signal.throwIfAborted();
                if (!offset) tracks.clear();
                const items = page.tracks.map((track) => {
                  const id = trackKey(track.ref);
                  tracks.set(id, track);
                  return {
                    id,
                    identity: id,
                    title: track.title,
                    subtitle: track.artists.join(' / '),
                    artwork: track.artwork,
                    onMorePress: () => details(track),
                    onPress: () => {
                      const queue = [...tracks.values()];
                      ctx.queue.replace(queue, queue.indexOf(tracks.get(id)!));
                      void ctx.playback.play().catch(ctx.rewindUi.reportError);
                    },
                  };
                });
                return {items, next: page.next};
              },
            },
          ];
        }
        const read = source.savedCollections;
        if (!read) return [];
        const kind = category === 'artists' ? 'artist' : 'album';
        return [
          {
            ...base,
            subscribe: (refresh) =>
              kind === 'artist'
                ? emitter.addListener('ArtistCollectionChanged', (id) => {
                    if (id === source.id) refresh();
                  }).remove
                : emitter.addListener('AlbumCollectionChanged', (event) => {
                    if (event.sourceId === source.id && event.accountId === String(accountId))
                      refresh();
                  }).remove,
            async read(offset, signal) {
              const favorites =
                kind === 'album' && account ? albumFavoritesFor(source, account) : undefined;
              const revision = favorites?.revision ?? 0;
              const page = await read(kind, {offset, limit: 30, signal});
              signal.throwIfAborted();
              if (page.signedOut) throw new Error('请重新登录' + source.name);
              favorites?.rememberPage(page.items, revision);
              return {
                items: page.items.map((item) => ({
                  id: item.id,
                  identity: JSON.stringify([source.id, item.id]),
                  title: item.title,
                  artwork: item.artwork,
                  round: kind === 'artist',
                  subtitle: [
                    item.byline,
                    item.count == null
                      ? undefined
                      : item.count +
                        ' ' +
                        (kind === 'artist' ? locales.ALBUM_COUNT : locales.SONG_COUNT),
                  ]
                    .filter(Boolean)
                    .join(' · '),
                  onPress: () =>
                    item.page
                      ? ctx.ui.navigate(item.page.id, item.page.params)
                      : ctx.ui.navigate('source-entity', {
                          sourceId: source.id,
                          kind,
                          id: item.id,
                          title: item.title,
                        }),
                })),
                next: page.next,
              };
            },
          },
        ];
      }),
    [ctx, sources, accounts, category, identities],
  );
  const visible = useMemo(() => {
    const ordered = category === 'albums' ? [...feeds, rewind] : [rewind, ...feeds];
    return selection ? ordered.filter(({id}) => id === selection) : ordered;
  }, [category, selection, feeds, rewind]);
  return visible;
}

type CollectionProps = {query: string; selection: string; grid?: boolean; sort?: Sort};
export function AllCollections({query, selection, grid, sort}: CollectionProps) {
  const ctx = getContext();
  const albums = useCollectionSources('albums', selection);
  const artists = useCollectionSources('artists', selection);
  const sources = useMemo(() => {
    const feeds: MediaResultSource[] = [];
    if (!selection || selection === rewindSource.id) {
      const local = ctx.get('playlists');
      const saved = ctx.get('libraryCollections');
      feeds.push({
        id: 'rewind/playlists',
        name: '回听',
        subscribe: (refresh) => {
          const stop = local?.subscribe(refresh);
          const release = saved?.subscribe(refresh);
          return () => {
            void stop?.();
            release?.();
          };
        },
        async read() {
          const lists = [
            ...(local?.snapshot() ?? []).map((list) => ({
              ...list,
              sourceId: rewindSource.id,
              artwork: list.artwork ?? list.tracks[0]?.artwork,
            })),
            ...(saved?.snapshot() ?? []).filter((item) => item.kind === 'playlist'),
          ];
          return {
            items: lists.map(({id, title, artwork, sourceId}) => ({
              id: JSON.stringify([sourceId, id]),
              title,
              artwork,
              subtitle: '歌单',
              onPress: () => ctx.rewindUi.navigate('PlaylistPage', {sourceId, id, title, artwork}),
            })),
          };
        },
      });
    }
    for (const source of ctx.sources.list()) {
      const account = ctx.catalogAccounts.get(source.id);
      if (
        (selection && selection !== source.id) ||
        !source.playlists ||
        source.id === rewindSource.id ||
        (account && !account.snapshot().loginProfile)
      )
        continue;
      const adapter = source.playlists;
      feeds.push({
        id: source.id + '/playlists',
        name: source.name,
        subscribe: (refresh) =>
          emitter.addListener('SourcePlaylistChanged', (event) => {
            if (event.sourceId === source.id) refresh();
          }).remove,
        async read(_, signal) {
          const lists = await adapter.list({signal});
          return {
            items: lists.map(({id, title, artwork, writable, trackCount}) => ({
              id,
              title,
              artwork,
              subtitle: trackCount == null ? '歌单' : '歌单 · ' + trackCount + ' 首',
              onPress: () =>
                ctx.rewindUi.navigate('PlaylistPage', {
                  sourceId: source.id,
                  id,
                  title,
                  artwork,
                  writable,
                }),
            })),
          };
        },
      });
    }
    for (const [kind, group] of [
      ['专辑', albums],
      ['艺人', artists],
    ] as const) {
      for (const feed of group) {
        if (feed.login) continue;
        feeds.push({
          ...feed,
          id: kind + '/' + feed.id,
          async read(offset, signal) {
            const page = await feed.read(offset, signal);
            return {
              ...page,
              items: page.items.map((item) => ({
                ...item,
                identity: item.identity && kind + '/' + item.identity,
                subtitle: [kind, item.subtitle].filter(Boolean).join(' · '),
              })),
            };
          },
        });
      }
    }
    return feeds;
  }, [ctx, albums, artists, selection]);
  return (
    <PagedMediaList
      key={selection}
      sources={sources}
      filter={query}
      emptyLabel={query ? '没有匹配的收藏' : '暂无收藏'}
      grid={grid}
      hideSource={!!selection}
      compare={
        sort === 'title'
          ? (a, b) => a.title.localeCompare(b.title, 'zh-CN')
          : sort === 'recent'
            ? recentComparator(ctx.get('history')?.snapshot() ?? [], 'all')
            : undefined
      }
    />
  );
}

export function Collections({
  category,
  query,
  selection,
  grid,
  sort = 'added',
}: CollectionProps & {category: Exclude<LibraryCategory, 'downloads'>}) {
  const ctx = getContext();
  const visible = useCollectionSources(category, selection);
  return (
    <PagedMediaList
      key={selection}
      sources={visible}
      filter={query}
      emptyLabel={
        category === 'albums'
          ? locales.NO_FAVORITE_ALBUMS
          : category === 'artists'
            ? '暂无关注艺人'
            : '暂无喜爱歌曲'
      }
      grid={grid}
      hideSource={!!selection}
      compare={
        sort === 'title'
          ? (a, b) => a.title.localeCompare(b.title, 'zh-CN')
          : sort === 'recent'
            ? recentComparator(ctx.get('history')?.snapshot() ?? [], category)
            : undefined
      }
    />
  );
}

function recentComparator(history: readonly HistoryEntry[], category: string) {
  const positions = new Map<string, number>();
  for (const {track, playedAt, contextTitle} of history) {
    const titles =
      category === 'all'
        ? [contextTitle, track.album, ...track.artists]
        : category === 'albums'
          ? [track.album]
          : category === 'artists'
            ? track.artists
            : [track.title];
    for (const title of titles) if (title && !positions.has(title)) positions.set(title, playedAt);
  }
  return (a: MediaResult, b: MediaResult) =>
    (positions.get(b.title) ?? 0) - (positions.get(a.title) ?? 0);
}

export default function LibrarySongs({route, navigation}: ScreenProps<'LibrarySongs'>) {
  const {category} = route.params;
  const [query, setQuery] = useState('');
  const [sourceId, setSourceId] = useState('');
  const sources = useLibrarySources(getContext(), category === 'downloads');
  const selection = sources.some(({id}) => id === sourceId) ? sourceId : '';
  return (
    <PageContainer
      largeTitle
      title={categoryLabels[category]}
      goBack={navigation.goBack}
      textInput={category !== 'downloads'}
      searchText={query}
      onChangeText={setQuery}
    >
      <SourceFilterBar sources={sources} selected={selection} onChange={setSourceId} />
      {category === 'downloads' ? (
        <Downloads sourceId={selection} />
      ) : (
        <Collections key={category} category={category} query={query} selection={selection} />
      )}
    </PageContainer>
  );
}

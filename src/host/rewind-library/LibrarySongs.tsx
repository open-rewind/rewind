// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useCallback, useMemo, useState, useSyncExternalStore} from 'react';
import {FlatList, StyleSheet, View} from 'react-native';
import type {MusicAccount, Track} from '@openrewind/music';
import {getContext} from '../shared/rewind-ui/runtime';
import {PageContainer} from '../shared/rewind-ui/components';
import MediaRow from '../shared/rewind-ui/components/MediaRow';
import Text from '../shared/rewind-ui/components/Text';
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
import {palette} from '../shared/rewind-ui/theme/constants';
import SourceFilterMenu from './SourceFilterMenu';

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

export function Downloads() {
  const ctx = getContext();
  const entries = useSyncExternalStore(ctx.musicLibrary.subscribe, ctx.musicLibrary.snapshot);
  const tracks = useMemo(
    () =>
      entries
        .filter((item) => item.offlineFile)
        .sort((a, b) => (b.addedAt ?? 0) - (a.addedAt ?? 0))
        .map((item) => item.track),
    [entries],
  );
  return (
    <FlatList
      contentContainerStyle={{paddingHorizontal: 20}}
      data={tracks}
      ListEmptyComponent={<Text style={styles.empty}>暂无下载</Text>}
      keyExtractor={(item) => trackKey(item.ref)}
      renderItem={({item, index}) => (
        <MediaRow
          title={item.title}
          subtitle={[item.artists.join(' / '), ctx.sources.get(item.ref.sourceId)?.name]
            .filter(Boolean)
            .join(' · ')}
          artwork={item.artwork}
          onMorePress={() => details(item)}
          onPress={() => {
            ctx.queue.replace(tracks, index);
            void ctx.playback.play().catch(ctx.rewindUi.reportError);
          }}
        />
      )}
    />
  );
}

export function Collections({
  category,
  query,
}: {
  category: Exclude<LibraryCategory, 'downloads'>;
  query: string;
}) {
  const ctx = getContext();
  const [selection, setSelection] = useState('');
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
      id: 'rewind',
      name: '回听',
      subscribe: (notify) =>
        category === 'liked' ? library.subscribe(notify) : (saved?.subscribe(notify) ?? (() => {})),
      async read() {
        if (category === 'liked') {
          const tracks = library
            .snapshot()
            .filter(({liked, addedAt}) => liked || addedAt !== undefined)
            .map(({track}) => track);
          return {
            items: tracks.map((track, index): MediaResult => ({
              id: trackKey(track.ref),
              identity: trackKey(track.ref),
              title: track.title,
              subtitle: [track.artists.join(' / '), ctx.sources.get(track.ref.sourceId)?.name]
                .filter(Boolean)
                .join(' · '),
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
                subtitle: [byline, ctx.sources.get(sourceId)?.name].filter(Boolean).join(' · '),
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
    [category, ctx, library, saved, sources],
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
              const page = await read(kind, {offset, limit: 30, signal});
              if (page.signedOut) throw new Error('请重新登录' + source.name);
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
  const filters = useMemo(() => [rewind, ...feeds], [rewind, feeds]);
  const selected = filters.find(({id}) => id === selection);
  const visible = useMemo(() => (selected ? [selected] : filters), [selected, filters]);
  return (
    <>
      {filters.length > 1 && (
        <View style={styles.filters}>
          <SourceFilterMenu sources={filters} selected={selected?.id} onChange={setSelection} />
        </View>
      )}
      <PagedMediaList sources={visible} filter={query} />
    </>
  );
}

export default function LibrarySongs({route, navigation}: ScreenProps<'LibrarySongs'>) {
  const {category} = route.params;
  const [query, setQuery] = useState('');
  return (
    <PageContainer
      largeTitle
      title={categoryLabels[category]}
      goBack={navigation.goBack}
      textInput={category !== 'downloads'}
      searchText={query}
      onChangeText={setQuery}
    >
      {category === 'downloads' ? (
        <Downloads />
      ) : (
        <Collections key={category} category={category} query={query} />
      )}
    </PageContainer>
  );
}

const styles = StyleSheet.create({
  filters: {paddingHorizontal: 20},
  empty: {paddingVertical: 18, color: palette.secondaryText},
});

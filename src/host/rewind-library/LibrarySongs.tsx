// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useMemo, useState, useSyncExternalStore} from 'react';
import {FlatList, StyleSheet, Text, useWindowDimensions} from 'react-native';
import type {Track} from '@openrewind/music';
import {getContext} from '../shared/rewind-ui/runtime';
import {PageContainer} from '../shared/rewind-ui/components';
import MediaRow from '../shared/rewind-ui/components/MediaRow';
import type {ScreenProps} from '../shared/rewind-ui/navigation/types';
import {showTrackDetails} from '../shared/rewind-ui/modals/commands';
import {fromTrack} from '../shared/catalog-ui/services/cordisTracks';
import {palette} from '../shared/rewind-ui/theme/constants';
import {trackKey} from '../music-library';
import locales from '../shared/rewind-ui/locales';
import {ChoiceRow} from './SourceTabs';
import Subscriptions from './Subscriptions';
import AccountFavoriteSongs from './AccountFavoriteSongs';

export const categoryLabels = {
  artists: locales.LIBRARY_ARTISTS,
  albums: locales.LIBRARY_ALBUMS,
  songs: locales.LIBRARY_SONGS,
  downloads: locales.LIBRARY_DOWNLOADS,
  liked: locales.LIBRARY_LIKED,
};
export type LibraryCategory = keyof typeof categoryLabels;
export default function LibrarySongs({route, navigation}: ScreenProps<'LibrarySongs'>) {
  const ctx = getContext();
  const entries = useSyncExternalStore(ctx.musicLibrary.subscribe, ctx.musicLibrary.snapshot);
  const {category, group} = route.params;
  const sources = useSyncExternalStore(
    (listener) => ctx.sources.subscribe(listener),
    () => ctx.sources.list(),
  );
  const accounts = useSyncExternalStore(
    (listener) => ctx.catalogAccounts.subscribe(listener),
    () => ctx.catalogAccounts.list(),
  );
  const [scope, setScope] = useState('library');
  const [query, setQuery] = useState('');
  const {width, fontScale} = useWindowDimensions();
  const browseSources = !group && (category === 'artists' || category === 'albums');
  const likedSources = category === 'liked';
  const visibleAccounts = likedSources
    ? accounts.filter((entry) => ctx.sources.get(entry.id)?.favorites)
    : accounts.filter((entry) => ctx.sources.get(entry.id)?.savedCollections);
  const account =
    browseSources || likedSources ? visibleAccounts.find((entry) => entry.id === scope) : undefined;
  const favorites = account && likedSources ? ctx.sources.get(account.id)?.favorites : undefined;
  const collections =
    account && browseSources ? ctx.sources.get(account.id)?.savedCollections : undefined;
  const accountId = useSyncExternalStore(
    (listener) => account?.subscribe(listener) ?? (() => {}),
    () => account?.snapshot().loginProfile?.userId,
  );
  const sourceOptions = Object.fromEntries([
    ['library', likedSources ? '本机喜爱' : locales.MUSIC_LIBRARY],
    ...visibleAccounts.map((entry) => [entry.id, ctx.sources.get(entry.id)?.name ?? entry.id]),
  ]);
  const tracks = useMemo(
    () =>
      entries
        .filter((e) =>
          category === 'downloads'
            ? !!e.offlineFile
            : category === 'liked'
              ? e.liked &&
                sources.some(
                  (source) => source.id === e.track.ref.sourceId && !source.favorites?.set,
                )
              : e.addedAt !== undefined,
        )
        .sort((a, b) => (b.addedAt ?? 0) - (a.addedAt ?? 0))
        .map((e) => e.track),
    [entries, category, sources],
  );
  const groups = useMemo(() => {
    const result = new Map<string, {title: string; tracks: Track[]}>();
    if (category !== 'artists' && category !== 'albums') return result;
    for (const track of tracks) {
      const data = track.catalogTrack;
      const album = data?.al ?? data?.album;
      const albumId =
        typeof album === 'object' && album && !Array.isArray(album)
          ? (album.mid ?? album.id)
          : undefined;
      const artists = data?.ar ?? data?.artists ?? (Array.isArray(data?.singer) ? data.singer : []);
      for (const title of new Set(
        category === 'artists' ? track.artists : track.album ? [track.album] : [],
      )) {
        const artist = artists.find((item) => item.name === title);
        const identity =
          category === 'artists'
            ? (artist?.mid ?? artist?.id ?? title)
            : (albumId ?? data?.albummid ?? data?.albumId ?? [title, track.artists]);
        const key = JSON.stringify([track.ref.sourceId, identity]);
        const collection = result.get(key);
        if (collection) collection.tracks.push(track);
        else result.set(key, {title, tracks: [track]});
      }
    }
    return result;
  }, [category, tracks]);
  const selected = group ? groups.get(group) : undefined;
  const songs = group ? (selected?.tracks ?? []) : tracks;
  const empty = <Text style={styles.empty}>{locales.EMPTY_FEED}</Text>;
  return (
    <PageContainer
      largeTitle
      title={selected?.title ?? categoryLabels[category]}
      goBack={navigation.goBack}
      textInput={browseSources}
      searchText={query}
      onChangeText={setQuery}
    >
      {(browseSources || likedSources) && visibleAccounts.length > 0 && (
        <ChoiceRow options={sourceOptions} value={account?.id ?? 'library'} onSelect={setScope} />
      )}
      {account && favorites ? (
        <AccountFavoriteSongs key={account.id} ctx={ctx} account={account} favorites={favorites} />
      ) : account && collections ? (
        <Subscriptions
          key={JSON.stringify([account.id, accountId, category])}
          sourceId={account.id}
          signedIn={accountId != null}
          read={collections}
          sourceName={sourceOptions[account.id]}
          kind={category === 'artists' ? 'artist' : 'album'}
          query={query}
          columns={
            category === 'albums' && width >= 320 && fontScale < 1.4 ? (width >= 620 ? 3 : 2) : 1
          }
          onOpen={(item) =>
            item.page
              ? ctx.ui.navigate(item.page.id, item.page.params)
              : ctx.ui.navigate('source-entity', {
                  sourceId: account.id,
                  kind: category === 'artists' ? 'artist' : 'album',
                  id: item.id,
                  title: item.title,
                })
          }
          onAccount={() => ctx.ui.navigate(account.page)}
        />
      ) : browseSources ? (
        <FlatList
          contentContainerStyle={styles.list}
          data={[...groups].filter(([, entry]) =>
            entry.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()),
          )}
          keyExtractor={([key]) => key}
          ListEmptyComponent={empty}
          renderItem={({item: [key, collection]}) => (
            <MediaRow
              title={collection.title}
              subtitle={[
                ctx.sources.get(collection.tracks[0].ref.sourceId)?.name,
                collection.tracks.length + ' ' + locales.SONG_COUNT,
              ]
                .filter(Boolean)
                .join(' · ')}
              artwork={collection.tracks[0].artwork}
              round={category === 'artists'}
              onPress={() => navigation.navigate('LibrarySongs', {category, group: key})}
            />
          )}
        />
      ) : (
        <FlatList
          contentContainerStyle={styles.list}
          data={songs}
          keyExtractor={(track) => trackKey(track.ref)}
          ListEmptyComponent={empty}
          renderItem={({item, index}) => (
            <MediaRow
              title={item.title}
              subtitle={[
                item.artists.join(' / '),
                ctx.sources.get(item.ref.sourceId)?.name ?? locales.FAVORITE_SOURCE_DISABLED,
              ]
                .filter(Boolean)
                .join(' · ')}
              artwork={item.artwork}
              onPress={() => {
                ctx.queue.replace(songs, index);
                void ctx.playback.play().catch(ctx.rewindUi.reportError);
              }}
              moreLabel={locales.MORE_ACTIONS + ' · ' + item.title}
              onMorePress={() => {
                const song = fromTrack(item);
                showTrackDetails({song, api: song.api});
              }}
            />
          )}
        />
      )}
    </PageContainer>
  );
}
const styles = StyleSheet.create({
  list: {paddingHorizontal: 20, paddingBottom: 20},
  empty: {paddingVertical: 20, color: palette.secondaryText},
});

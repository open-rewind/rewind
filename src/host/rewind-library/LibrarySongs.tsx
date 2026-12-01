// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useMemo, useSyncExternalStore} from 'react';
import {FlatList, StyleSheet, Text} from 'react-native';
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
  const tracks = useMemo(
    () =>
      entries
        .filter((e) =>
          category === 'downloads'
            ? !!e.offlineFile
            : category === 'liked'
              ? e.liked
              : e.addedAt !== undefined,
        )
        .sort((a, b) => (b.addedAt ?? 0) - (a.addedAt ?? 0))
        .map((e) => e.track),
    [entries, category],
  );
  const groups = useMemo(() => {
    const result = new Map<string, {title: string; tracks: Track[]}>();
    if (category !== 'artists' && category !== 'albums') return result;
    for (const track of tracks) {
      const album = track.catalogTrack?.al ?? track.catalogTrack?.album;
      const albumId =
        typeof album === 'object' && album && !Array.isArray(album)
          ? (album.mid ?? album.id)
          : undefined;
      for (const title of new Set(
        category === 'artists' ? track.artists : track.album ? [track.album] : [],
      )) {
        const key =
          category === 'artists'
            ? title
            : JSON.stringify([
                track.ref.sourceId,
                albumId ?? track.catalogTrack?.albummid ?? [title, track.artists],
              ]);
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
    >
      {!group && (category === 'artists' || category === 'albums') ? (
        <FlatList
          contentContainerStyle={styles.list}
          data={[...groups]}
          keyExtractor={([key]) => key}
          ListEmptyComponent={empty}
          renderItem={({item: [key, collection]}) => (
            <MediaRow
              title={collection.title}
              subtitle={collection.tracks.length + ' ' + locales.SONG_COUNT}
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

// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useMemo, useSyncExternalStore} from 'react';
import {StyleSheet, View} from 'react-native';
import type {Context} from '@openrewind/core';
import type {MusicSource, Playlist, Track} from '@openrewind/music';
import MediaRow from '../../shared/rewind-ui/components/MediaRow';
import Text from '../../shared/rewind-ui/components/Text';
import {fromTrack} from '../../shared/catalog-ui/services/cordisTracks';
import {palette} from '../../shared/rewind-ui/theme/constants';
import locales from '../../shared/rewind-ui/locales';
import {useOptionalService} from '../../shared/rewind-ui/useOptionalService';
import AggregateSearchResults from './AggregateSearchResults';
import {trackKey} from '../../music-library';

const empty: readonly Playlist[] = [];

const noEntries = [] as const;
export default function LibrarySearch({
  ctx,
  query,
  sources,
}: {
  ctx: Context;
  query: string;
  sources: readonly MusicSource[];
}) {
  const collection = useOptionalService(ctx, 'playlists');
  const library = useOptionalService(ctx, 'musicLibrary');
  const entries = useSyncExternalStore(
    (listener) => library?.subscribe(listener) ?? (() => {}),
    () => library?.snapshot() ?? noEntries,
  );
  const playlists = useSyncExternalStore(
    (listener) => {
      const stop = collection?.subscribe(listener);
      return () => {
        void stop?.();
      };
    },
    () => collection?.snapshot() ?? empty,
  );
  const term = query.toLocaleLowerCase();
  const matches = playlists
    .filter(({title}) => title.toLocaleLowerCase().includes(term))
    .slice(0, 8);
  const saved = useMemo(() => {
    const found = new Map<string, Track>();
    const include = (track: Track) => {
      if (
        [track.title, track.album, ...track.artists].some((text) =>
          text?.toLocaleLowerCase().includes(term),
        )
      )
        found.set(trackKey(track.ref), track);
    };
    for (const {tracks} of playlists) for (const track of tracks) include(track);
    for (const {track} of entries) include(track);
    return [...found.values()];
  }, [entries, playlists, term]);
  return (
    <AggregateSearchResults
      query={query}
      sources={sources}
      savedTracks={saved}
      headerHasMatches={matches.length > 0}
      emptyMessage={locales.NO_LOCAL_SEARCH_RESULTS}
      header={
        <View>
          {matches.length > 0 && (
            <Text accessibilityRole="header" style={styles.title}>
              {locales.HOT_PLAYLISTS}
            </Text>
          )}
          {matches.map((playlist) => (
            <MediaRow
              key={playlist.id}
              title={playlist.title}
              artwork={playlist.artwork}
              subtitle={`${playlist.tracks.length} ${locales.SONG_COUNT}`}
              onPress={() =>
                ctx.rewindUi.navigate('CustomPlaylist', {
                  index: playlists.indexOf(playlist),
                  playlist: {
                    id: playlist.id,
                    title: playlist.title,
                    img: playlist.artwork ?? '',
                    tracks: playlist.tracks.map(fromTrack),
                  },
                })
              }
            />
          ))}
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  title: {color: palette.text, fontSize: 16, fontWeight: '700', paddingTop: 12, paddingBottom: 4},
});

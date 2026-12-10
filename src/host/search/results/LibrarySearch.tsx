// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {themedStyles, useDisplayColors} from '../../shared/rewind-ui/theme/useDisplayColors';
import {useMemo, useSyncExternalStore} from 'react';
import {StyleSheet, View} from 'react-native';
import type {Context} from '@openrewind/core';
import type {MusicSource, Playlist, Track} from '@openrewind/music';
import MediaRow from '../../shared/rewind-ui/components/MediaRow';
import Text from '../../shared/rewind-ui/components/Text';
import {rewindSource, sourceIds} from '../../shared/catalog-ui/services/sourceIds';
import locales from '../../shared/rewind-ui/locales';
import {useOptionalService} from '../../shared/rewind-ui/useOptionalService';
import AggregateSearchResults from './AggregateSearchResults';
import {trackKey} from '../../music-library';
import SourceMark from '../../shared/catalog-ui/SourceMark';

const rewindMark = {
  label: rewindSource.name,
  content: <SourceMark {...rewindSource} size={18} />,
};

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
  const themeColors = useDisplayColors();
  const styles = resolveStyles(themeColors);

  const collection = useOptionalService(ctx, 'playlists');
  const library = useOptionalService(ctx, 'musicLibrary');
  const collections = useOptionalService(ctx, 'libraryCollections');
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
  const savedCollections = useSyncExternalStore(
    (listener) => {
      const stop = collections?.subscribe(listener);
      return () => void stop?.();
    },
    () => collections?.snapshot() ?? noEntries,
  );
  const term = query.toLocaleLowerCase();
  const matches = playlists
    .filter(({title}) => title.toLocaleLowerCase().includes(term))
    .slice(0, 8);
  const collectionMatches = savedCollections
    .filter(({title, byline}) =>
      [title, byline].some((text) => text?.toLocaleLowerCase().includes(term)),
    )
    .slice(0, 16);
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
      headerHasMatches={matches.length > 0 || collectionMatches.length > 0}
      emptyMessage={locales.NO_LOCAL_SEARCH_RESULTS}
      header={
        <View>
          {matches.length > 0 && (
            <Text accessibilityRole="header" style={styles.title}>
              {locales.LIBRARY_PLAYLISTS}
            </Text>
          )}
          {matches.map((playlist) => (
            <MediaRow
              key={playlist.id}
              title={playlist.title}
              trailing={rewindMark}
              artwork={playlist.artwork}
              subtitle={`${playlist.tracks.length} ${locales.SONG_COUNT}`}
              onPress={() =>
                ctx.rewindUi.navigate('PlaylistPage', {
                  sourceId: sourceIds.local,
                  id: playlist.id,
                  title: playlist.title,
                  artwork: playlist.artwork,
                })
              }
            />
          ))}
          {collectionMatches.map(({kind, sourceId, id, title, artwork, byline}) => (
            <MediaRow
              key={JSON.stringify([kind, sourceId, id])}
              title={title}
              artwork={artwork}
              round={kind === 'artist'}
              trailing={rewindMark}
              subtitle={[
                kind === 'artist' ? locales.LIBRARY_ARTISTS : locales.LIBRARY_ALBUMS,
                byline,
              ]
                .filter(Boolean)
                .join(' · ')}
              onPress={() => {
                const source = ctx.sources.get(sourceId);
                const details = kind === 'artist' ? source?.artistDetails : source?.albumDetails;
                if (!details && source?.entityTracks)
                  ctx.ui.navigate('source-entity', {sourceId, kind, id, title});
                else
                  ctx.rewindUi.navigate(kind === 'artist' ? 'ArtistPage' : 'AlbumPage', {
                    sourceId,
                    id,
                    title,
                    artwork,
                  });
              }}
            />
          ))}
        </View>
      }
    />
  );
}

const resolveStyles = themedStyles((themeColors) =>
  StyleSheet.create({
    title: {
      color: themeColors.text,
      fontSize: 16,
      fontWeight: '700',
      paddingTop: 12,
      paddingBottom: 4,
    },
  }),
);

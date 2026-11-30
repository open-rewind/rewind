// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useSyncExternalStore} from 'react';
import {StyleSheet, View} from 'react-native';
import type {Context} from '@openrewind/core';
import type {Playlist, Track} from '@openrewind/music';
import MediaRow from '../../shared/rewind-ui/components/MediaRow';
import Text from '../../shared/rewind-ui/components/Text';
import {fromTrack} from '../../shared/catalog-ui/services/cordisTracks';
import {playTracks} from '../../shared/rewind-ui/player/commands';
import {palette} from '../../shared/rewind-ui/theme/constants';
import locales from '../../shared/rewind-ui/locales';

const empty: readonly Playlist[] = [];

export default function LibrarySearch({ctx, query}: {ctx: Context; query: string}) {
  const collection = useSyncExternalStore(
    (listener) =>
      ctx.on('internal/service', (name) => {
        if (name === 'playlists') listener();
      }),
    () => ctx.get('playlists'),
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
  const saved = new Map<string, Track>();
  const localSource = ctx.sources.get('org.openrewind.local');
  for (const {tracks} of playlists) {
    for (const track of tracks) {
      if (localSource?.id === track.ref.sourceId) continue;
      if (
        [track.title, track.album, ...track.artists].some((text) =>
          text?.toLocaleLowerCase().includes(term),
        )
      )
        saved.set(JSON.stringify(track.ref), track);
      if (saved.size >= 8) break;
    }
    if (saved.size >= 8) break;
  }
  return (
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
      {saved.size > 0 && (
        <Text accessibilityRole="header" style={styles.title}>
          {locales.SONGS_IN_PLAYLISTS}
        </Text>
      )}
      {[...saved].map(([key, track]) => (
        <MediaRow
          key={key}
          title={track.title}
          artwork={track.artwork}
          subtitle={track.artists.join(' / ')}
          onPress={() => {
            const song = fromTrack(track);
            playTracks({song, tracks: [song], api: song.api, index: 0, type: 'insert'});
          }}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  title: {color: palette.text, fontSize: 16, fontWeight: '700', paddingTop: 12, paddingBottom: 4},
});

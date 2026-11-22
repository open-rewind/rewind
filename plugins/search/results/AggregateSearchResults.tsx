import React, {useEffect, useMemo, useSyncExternalStore} from 'react';
import {ActivityIndicator, SectionList, StyleSheet, View} from 'react-native';
import type {MusicSource, Track} from '@openrewind/music';
import {AggregateSearch} from './AggregateSearch';
import {TextButton} from '../../shared/rewind-ui/components';
import Text from '../../shared/rewind-ui/components/Text';
import SongRow from '../../shared/rewind-ui/features/tracks/SongRow';
import {fromTrack} from '../../shared/catalog-ui/services/cordisTracks';
import {insertTracks, playTracks} from '../../shared/rewind-ui/player/commands';
import {showTrackDetails} from '../../shared/rewind-ui/modals/commands';
import {errorMessage} from '../../shared/rewind-ui/utils/types';

export default function AggregateSearchResults({
  query,
  sources,
}: {
  query: string;
  sources: readonly MusicSource[];
}) {
  const search = useMemo(() => new AggregateSearch(), []);
  const groups = useSyncExternalStore(search.subscribe, search.snapshot);
  useEffect(() => {
    search.update(query, sources);
  }, [search, query, sources]);
  useEffect(() => () => search.dispose(), [search]);
  const tracks = groups.flatMap((group) => group.tracks).map(fromTrack);
  const play = (track: Track) => {
    const song = fromTrack(track);
    const index = tracks.findIndex(
      (item) =>
        item.sourceRef?.sourceId === track.ref.sourceId &&
        item.sourceRef.trackId === track.ref.trackId,
    );
    playTracks({song, tracks, index, api: song.api, type: 'insert'});
  };
  return (
    <SectionList
      sections={groups.map((group) => ({...group, data: group.tracks}))}
      stickySectionHeadersEnabled={false}
      keyExtractor={(track) => JSON.stringify(track.ref)}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{paddingBottom: 80}}
      ListEmptyComponent={<Text style={styles.status}>没有已启用的音源</Text>}
      renderSectionHeader={({section}) => <Text style={styles.title}>{section.source.name}</Text>}
      renderItem={({item}) => {
        const song = fromTrack(item);
        return (
          <SongRow
            song={item.title}
            singer={item.artists.join(' / ')}
            album={item.album}
            img={item.artwork}
            songItem={song}
            onPress={() => play(item)}
            addToQueue={() => insertTracks({tracks: [song], api: song.api})}
            detail={() => showTrackDetails({song, api: song.api})}
          />
        );
      }}
      renderSectionFooter={({section}) => (
        <View style={styles.status}>
          {section.loading ? (
            <ActivityIndicator color="#ddd" />
          ) : section.error ? (
            <>
              <Text selectable>{errorMessage(section.error)}</Text>
              <TextButton text="重试" onPress={() => search.load(section.source.id)} />
            </>
          ) : section.cursor ? (
            <TextButton text="加载更多" onPress={() => search.load(section.source.id)} />
          ) : !section.tracks.length ? (
            <Text>无搜索结果</Text>
          ) : null}
        </View>
      )}
    />
  );
}
const styles = StyleSheet.create({
  title: {
    fontSize: 16,
    fontWeight: 'bold',
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 8,
  },
  status: {alignItems: 'center', padding: 12, gap: 8},
});

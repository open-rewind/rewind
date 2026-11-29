import React, {useEffect, useMemo, useSyncExternalStore} from 'react';
import {ActivityIndicator, SectionList, StyleSheet, View} from 'react-native';
import type {MusicSource, Track} from '@openrewind/music';
import {AggregateSearch, rankSearchMatches, type SearchGroup} from './AggregateSearch';
import {TextButton} from '../../shared/rewind-ui/components';
import Text from '../../shared/rewind-ui/components/Text';
import MediaRow from '../../shared/rewind-ui/components/MediaRow';
import {fromTrack} from '../../shared/catalog-ui/services/cordisTracks';
import {playTracks} from '../../shared/rewind-ui/player/commands';
import {showTrackActions, showTrackDetails} from '../../shared/rewind-ui/modals/commands';
import {errorMessage} from '../../shared/rewind-ui/utils/types';
import {palette} from '../../shared/rewind-ui/theme/constants';

interface ResultsSection {
  key: string;
  title?: string;
  data: readonly Track[];
  group?: SearchGroup;
}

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
  const sections = useMemo(() => {
    const matches = groups.length > 1 ? rankSearchMatches(query, groups) : [];
    const promoted = new Set(matches);
    const sections: ResultsSection[] = matches.length
      ? [{key: 'matches', title: '最匹配', data: matches}]
      : [];
    for (const group of groups) {
      const data = group.tracks.filter((track) => !promoted.has(track));
      if (data.length || group.loading || group.error || group.cursor)
        sections.push({
          key: group.source.id,
          title: groups.length > 1 ? group.source.name : undefined,
          data,
          group,
        });
    }
    return sections;
  }, [groups, query]);
  const sourceNames = useMemo(() => new Map(sources.map(({id, name}) => [id, name])), [sources]);
  return (
    <SectionList<Track, ResultsSection>
      sections={sections}
      stickySectionHeadersEnabled={false}
      keyExtractor={(track) => JSON.stringify(track.ref)}
      keyboardShouldPersistTaps="handled"
      maintainVisibleContentPosition={{minIndexForVisible: 0, autoscrollToTopThreshold: 32}}
      contentContainerStyle={styles.list}
      ListEmptyComponent={
        sources.length && !groups.length ? undefined : (
          <Text style={styles.empty}>
            {sources.length ? '没有找到相关歌曲' : '没有已启用的音源'}
          </Text>
        )
      }
      renderSectionHeader={({section}) =>
        section.title ? <Text style={styles.title}>{section.title}</Text> : null
      }
      renderItem={({item}) => {
        const song = fromTrack(item);
        const subtitle = [item.artists.join(' / '), sourceNames.get(item.ref.sourceId)]
          .filter(Boolean)
          .join(' · ');
        return (
          <MediaRow
            title={item.title}
            subtitle={subtitle}
            artwork={item.artwork}
            onPress={() =>
              playTracks({song, tracks: [song], index: 0, api: song.api, type: 'insert'})
            }
            onLongPress={() => showTrackActions({item: song})}
            onMorePress={() => showTrackDetails({song, api: song.api})}
            moreLabel={`${item.title}的更多操作`}
          />
        );
      }}
      renderSectionFooter={({section: {group}}) => {
        if (!group || !(group.loading || group.error || group.cursor)) return null;
        return (
          <View style={styles.status}>
            {group.loading ? (
              <ActivityIndicator
                color={palette.accent}
                accessibilityLabel={`正在搜索${group.source.name}`}
              />
            ) : group.error ? (
              <>
                <Text selectable style={styles.subtitle}>
                  {errorMessage(group.error)}
                </Text>
                <TextButton text="重试" onPress={() => search.load(group.source.id)} />
              </>
            ) : (
              <TextButton text="加载更多" onPress={() => search.load(group.source.id)} />
            )}
          </View>
        );
      }}
    />
  );
}
const styles = StyleSheet.create({
  list: {paddingHorizontal: 20, paddingBottom: 20},
  title: {color: palette.text, fontSize: 16, fontWeight: '700', paddingTop: 14, paddingBottom: 8},
  subtitle: {fontSize: 13, color: palette.secondaryText},
  status: {alignItems: 'flex-start', paddingVertical: 10, gap: 4},
  empty: {textAlign: 'center', color: palette.secondaryText, paddingVertical: 28},
});

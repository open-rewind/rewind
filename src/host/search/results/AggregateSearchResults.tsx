import React, {useEffect, useMemo, useSyncExternalStore} from 'react';
import {ActivityIndicator, Pressable, SectionList, StyleSheet, View} from 'react-native';
import type {MusicSource, Track} from '@openrewind/music';
import {AggregateSearch, rankSearchMatches, type SearchGroup} from './AggregateSearch';
import {Icon, TextButton} from '../../shared/rewind-ui/components';
import Text from '../../shared/rewind-ui/components/Text';
import Artwork from '../../shared/rewind-ui/components/Artwork';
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
          <View style={styles.row}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={[item.title, subtitle].filter(Boolean).join('，')}
              onPress={() =>
                playTracks({song, tracks: [song], index: 0, api: song.api, type: 'insert'})
              }
              onLongPress={() => showTrackActions({item: song})}
              style={({pressed}) => [styles.track, pressed && styles.pressed]}
            >
              <Artwork uri={item.artwork} style={styles.cover} />
              <View style={styles.meta}>
                <Text style={styles.name} numberOfLines={1}>
                  {item.title}
                </Text>
                {!!subtitle && (
                  <Text style={styles.subtitle} numberOfLines={1}>
                    {subtitle}
                  </Text>
                )}
              </View>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${item.title}的更多操作`}
              style={styles.more}
              onPress={() => showTrackDetails({song, api: song.api})}
            >
              <Icon name="dots-vertical" size={20} color={palette.secondaryText} />
            </Pressable>
          </View>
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
  row: {flexDirection: 'row', alignItems: 'center'},
  track: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 62,
    gap: 12,
    borderRadius: 8,
  },
  cover: {width: 46, height: 46, borderRadius: 7},
  meta: {flex: 1, gap: 3, paddingVertical: 6},
  name: {fontSize: 16, fontWeight: '600', color: palette.text},
  subtitle: {fontSize: 13, color: palette.secondaryText},
  pressed: {backgroundColor: palette.surface},
  more: {width: 48, height: 48, alignItems: 'center', justifyContent: 'center'},
  status: {alignItems: 'flex-start', paddingVertical: 10, gap: 4},
  empty: {textAlign: 'center', color: palette.secondaryText, paddingVertical: 28},
});

import React, {useEffect, useMemo, useState, useSyncExternalStore, type ReactElement} from 'react';
import {ActivityIndicator, Pressable, SectionList, StyleSheet, View} from 'react-native';
import type {MusicSource, Track} from '@openrewind/music';
import {AggregateSearch, rankSearchMatches, type SearchGroup} from './AggregateSearch';
import {Icon, TextButton} from '../../shared/rewind-ui/components';
import Text from '../../shared/rewind-ui/components/Text';
import MediaRow from '../../shared/rewind-ui/components/MediaRow';
import {fromTrack} from '../../shared/catalog-ui/services/cordisTracks';
import {playTracks} from '../../shared/rewind-ui/player/commands';
import {showTrackActions, showTrackDetails} from '../../shared/rewind-ui/modals/commands';
import {errorMessage} from '../../shared/rewind-ui/utils/types';
import {palette} from '../../shared/rewind-ui/theme/constants';
import {groupRecordings} from './recordings';
import locales from '../../shared/rewind-ui/locales';
import {trackKey} from '../../music-library';
import timeFormatter from '../../shared/rewind-ui/utils/timeFormatter';

interface ResultRow {
  track: Track;
  options?: readonly Track[];
}

interface ResultsSection {
  key: string;
  title?: string;
  data: readonly ResultRow[];
  group?: SearchGroup;
}

export default function AggregateSearchResults({
  query,
  sources,
  header,
  emptyMessage,
  savedTracks,
  headerHasMatches,
}: {
  query: string;
  sources: readonly MusicSource[];
  header?: ReactElement;
  emptyMessage?: string;
  savedTracks?: readonly Track[];
  headerHasMatches?: boolean;
}) {
  const search = useMemo(() => new AggregateSearch(), []);
  const groups = useSyncExternalStore(search.subscribe, search.snapshot);
  const [expandedKey, setExpandedKey] = useState<string>();
  useEffect(() => {
    search.update(query, sources);
  }, [search, query, sources]);
  useEffect(() => () => search.dispose(), [search]);
  const sections = useMemo(() => {
    const matches = groups.length > 1 ? rankSearchMatches(query, groups) : [];
    const recordings = groupRecordings(groups.flatMap(({tracks}) => tracks));
    const used = new Set<Track>();
    const saved = new Set(savedTracks?.map((track) => trackKey(track.ref)));
    const rowsFor = (tracks: readonly Track[]) =>
      tracks.flatMap((track): ResultRow[] => {
        if (used.has(track) || saved.has(trackKey(track.ref))) return [];
        const options = recordings.get(track);
        for (const option of options ?? [track]) used.add(option);
        return [{track: options?.[0] ?? track, options}];
      });
    const promoted = rowsFor(matches);
    const sections: ResultsSection[] = promoted.length
      ? [{key: 'matches', title: '最匹配', data: promoted}]
      : [];
    if (savedTracks?.length)
      sections.unshift({
        key: 'library-songs',
        title: locales.ARTIST_SONGS,
        data: savedTracks.map((track) => ({track})),
      });
    for (const group of groups) {
      const data = rowsFor(group.tracks);
      if (data.length || group.loading || group.error || group.cursor)
        sections.push({
          key: group.source.id,
          title: groups.length > 1 ? group.source.name : undefined,
          data,
          group,
        });
    }
    return sections;
  }, [groups, query, savedTracks]);
  const sourceNames = useMemo(() => new Map(sources.map(({id, name}) => [id, name])), [sources]);
  return (
    <SectionList<ResultRow, ResultsSection>
      sections={sections}
      stickySectionHeadersEnabled={false}
      keyExtractor={({track}) => JSON.stringify(track.ref)}
      keyboardShouldPersistTaps="handled"
      maintainVisibleContentPosition={{minIndexForVisible: 0, autoscrollToTopThreshold: 32}}
      contentContainerStyle={styles.list}
      ListHeaderComponent={header}
      ListEmptyComponent={
        headerHasMatches || (sources.length && !groups.length) ? undefined : (
          <Text style={styles.empty}>
            {emptyMessage ?? (sources.length ? '没有找到相关歌曲' : '没有已启用的音源')}
          </Text>
        )
      }
      renderSectionHeader={({section}) =>
        section.title ? <Text style={styles.title}>{section.title}</Text> : null
      }
      renderItem={({item: {track, options}}) => {
        const key = JSON.stringify(track.ref);
        const open = expandedKey === key;
        const song = fromTrack(track);
        const subtitle = [
          track.artists.join(' / '),
          !options && sourceNames.get(track.ref.sourceId),
        ]
          .filter(Boolean)
          .join(' · ');
        const detail = [
          track.album,
          track.durationMs ? timeFormatter.parseTime(track.durationMs / 1000) : undefined,
        ]
          .filter(Boolean)
          .join(' · ');
        return (
          <View>
            <MediaRow
              title={track.title}
              subtitle={subtitle}
              detail={detail}
              artwork={track.artwork ?? options?.find((option) => option.artwork)?.artwork}
              disclosure={
                options
                  ? {label: locales.SEARCH_SOURCE_COUNT(options.length), expanded: open}
                  : undefined
              }
              onPress={options ? () => setExpandedKey(open ? undefined : key) : () => play(track)}
              onLongPress={options ? undefined : () => showTrackActions({item: song})}
              onMorePress={options ? undefined : () => showTrackDetails({song, api: song.api})}
              moreLabel={`${track.title}的更多操作`}
            />
            {open && options && (
              <View style={styles.options}>
                {options.map((option) => (
                  <SourceOption
                    key={option.ref.sourceId}
                    track={option}
                    label={sourceNames.get(option.ref.sourceId) ?? option.ref.sourceId}
                  />
                ))}
              </View>
            )}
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

function play(track: Track) {
  const song = fromTrack(track);
  return playTracks({song, tracks: [song], index: 0, api: song.api, type: 'insert'});
}

function SourceOption({track, label}: {track: Track; label: string}) {
  const song = fromTrack(track);
  return (
    <View style={styles.option}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${locales.PLAY} · ${label} · ${track.title}`}
        onPress={() => play(track)}
        style={({pressed}) => [styles.optionPlay, pressed && styles.pressed]}
      >
        <Icon name="play" size={16} color={palette.accent} />
        <Text style={styles.optionText}>{label}</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label} · ${track.title}的更多操作`}
        onPress={() => showTrackDetails({song, api: song.api})}
        style={({pressed}) => [styles.more, pressed && styles.pressed]}
      >
        <Icon name="dots-vertical" size={18} color={palette.secondaryText} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  list: {paddingHorizontal: 20, paddingBottom: 20},
  title: {color: palette.text, fontSize: 16, fontWeight: '700', paddingTop: 14, paddingBottom: 8},
  subtitle: {fontSize: 13, color: palette.secondaryText},
  status: {alignItems: 'flex-start', paddingVertical: 10, gap: 4},
  empty: {textAlign: 'center', color: palette.secondaryText, paddingVertical: 28},
  options: {
    marginLeft: 58,
    marginTop: 2,
    marginBottom: 10,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  option: {
    maxWidth: '100%',
    flexDirection: 'row',
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    backgroundColor: palette.surface,
    overflow: 'hidden',
  },
  optionPlay: {
    flexShrink: 1,
    minWidth: 48,
    minHeight: 48,
    paddingLeft: 9,
    paddingRight: 3,
    paddingVertical: 6,
    gap: 5,
    alignItems: 'center',
    flexDirection: 'row',
  },
  optionText: {flexShrink: 1, color: palette.text, fontSize: 13, fontWeight: '600'},
  more: {width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center'},
  pressed: {backgroundColor: palette.elevated},
});

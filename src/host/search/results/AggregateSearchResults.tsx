import {themedStyles, useDisplayColors} from '../../shared/rewind-ui/theme/useDisplayColors';
import React, {
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactElement,
} from 'react';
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
import Animated, {LinearTransition} from 'react-native-reanimated';
import {ReducedMotionContext} from '../../shared/rewind-ui/theme/motion';
import SourceMark from '../../shared/catalog-ui/SourceMark';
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
  const themeColors = useDisplayColors();
  const styles = resolveStyles(themeColors);

  const colors = themeColors;
  const reduced = useContext(ReducedMotionContext);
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
      ListHeaderComponent={
        <>
          {groups
            .filter((group) => group.error)
            .map((group) => (
              <Pressable
                key={group.source.id}
                accessibilityRole="button"
                style={[styles.failure, {backgroundColor: colors.bar}]}
                onPress={() => search.load(group.source.id)}
              >
                <Text style={{color: colors.secondaryText}}>
                  {group.source.name} · {errorMessage(group.error)} · 重试
                </Text>
              </Pressable>
            ))}
          {header}
        </>
      }
      ListEmptyComponent={
        headerHasMatches || (sources.length && !groups.length) ? undefined : (
          <Text style={[styles.empty, {color: colors.secondaryText}]}>
            {emptyMessage ?? (sources.length ? '没有找到相关歌曲' : '没有已启用的音源')}
          </Text>
        )
      }
      renderSectionHeader={({section}) =>
        section.title ? (
          <Text style={[styles.title, {color: colors.text}]}>{section.title}</Text>
        ) : null
      }
      renderItem={({item: {track, options}}) => {
        const key = JSON.stringify(track.ref);
        const open = expandedKey === key;
        const song = fromTrack(track);
        const subtitle = [
          track.artists.join(' / '),
          track.album,
          !options && sources.length > 1 && sourceNames.get(track.ref.sourceId),
        ]
          .filter(Boolean)
          .join(' · ');
        const duration = track.durationMs
          ? timeFormatter.parseTime(track.durationMs / 1000)
          : undefined;
        return (
          <Animated.View layout={reduced ? undefined : LinearTransition.duration(180)}>
            <MediaRow
              title={track.title}
              subtitle={subtitle}
              duration={duration}
              artwork={track.artwork ?? options?.find((option) => option.artwork)?.artwork}
              disclosure={
                options
                  ? {
                      label: String(options.length),
                      accessibilityLabel: `${options.length} 个音源`,
                      dots: OptionDots(options),
                      expanded: open,
                    }
                  : undefined
              }
              onPress={options ? () => setExpandedKey(open ? undefined : key) : () => play(track)}
              onLongPress={options ? undefined : () => showTrackActions({item: song})}
              onMorePress={() => showTrackDetails({song, api: song.api})}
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
          </Animated.View>
        );
      }}
      renderSectionFooter={({section: {group}}) => {
        if (!group || group.error || !(group.loading || group.cursor)) return null;
        return (
          <View style={styles.status}>
            {group.loading ? (
              <ActivityIndicator
                color={colors.accent}
                accessibilityLabel={`正在搜索${group.source.name}`}
              />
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

const sourceTone: Record<string, string> = {
  'org.openrewind.netease': '#c93b44',
  'org.openrewind.qqmusic': '#1e8e5a',
  'org.openrewind.local': '#8b6532',
};

function OptionDots(options: readonly Track[]) {
  return [...new Set(options.map((option) => option.ref.sourceId))]
    .slice(0, 3)
    .map((id) => sourceTone[id] ?? '#76a9e0');
}

function SourceOption({track, label}: {track: Track; label: string}) {
  const themeColors = useDisplayColors();
  const styles = resolveStyles(themeColors);

  const song = fromTrack(track);
  const colors = themeColors;
  return (
    <View style={[styles.option, {borderColor: colors.hairline, backgroundColor: colors.bar}]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${locales.PLAY} · ${label} · ${track.title}`}
        onPress={() => play(track)}
        style={({pressed}) => [styles.optionPlay, pressed && styles.pressed]}
      >
        <SourceMark id={track.ref.sourceId} name={label} size={19} />
        <View style={{flex: 1}}>
          <Text style={[styles.optionText, {color: colors.text}]}>{label}</Text>
          <Text style={[styles.subtitle, {color: colors.secondaryText}]} numberOfLines={2}>
            {[
              track.album,
              track.durationMs ? timeFormatter.parseTime(track.durationMs / 1000) : undefined,
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </View>
        <Icon name="play" size={17} color={colors.accent} />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label} · ${track.title}的更多操作`}
        onPress={() => showTrackDetails({song, api: song.api})}
        style={({pressed}) => [styles.more, pressed && styles.pressed]}
      >
        <Icon name="dots-vertical" size={18} color={colors.secondaryText} />
      </Pressable>
    </View>
  );
}

const resolveStyles = themedStyles((themeColors) =>
  StyleSheet.create({
    list: {paddingHorizontal: 20, paddingBottom: 20},
    title: {fontSize: 16, fontWeight: '700', paddingTop: 14, paddingBottom: 8},
    subtitle: {fontSize: 12, fontVariant: ['tabular-nums']},
    status: {alignItems: 'flex-start', paddingVertical: 10, gap: 4},
    empty: {textAlign: 'center', paddingVertical: 28},
    failure: {
      minHeight: 44,
      justifyContent: 'center',
      borderRadius: 8,
      paddingHorizontal: 10,
      marginBottom: 6,
    },
    options: {
      marginLeft: 58,
      marginTop: 2,
      marginBottom: 10,
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    option: {
      width: '100%',
      flexDirection: 'row',
      borderRadius: 10,
      borderWidth: StyleSheet.hairlineWidth,
      overflow: 'hidden',
    },
    optionPlay: {
      flex: 1,
      minWidth: 48,
      minHeight: 48,
      paddingLeft: 9,
      paddingRight: 3,
      paddingVertical: 6,
      gap: 5,
      alignItems: 'center',
      flexDirection: 'row',
    },
    optionText: {fontSize: 13, fontWeight: '600'},
    more: {width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center'},
    pressed: {backgroundColor: themeColors.elevated},
  }),
);

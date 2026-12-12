import {themedStyles, useDisplayColors} from '../../shared/rewind-ui/theme/useDisplayColors';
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
import {FloatingSheet} from '@openrewind/core/ui';
import {ScrollView} from 'react-native';
import {useNetInfo} from '@react-native-community/netinfo';
import {getContext} from '../../shared/rewind-ui/runtime';
import SourceMark from '../../shared/catalog-ui/SourceMark';
import {groupRecordings, preferredRecording} from './recordings';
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
  requestPermission = false,
}: {
  requestPermission?: boolean;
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
  const ctx = getContext();
  const {isConnected} = useNetInfo();
  const [picker, setPicker] = useState<readonly Track[]>();
  const [pinned, setPinned] = useState<readonly string[]>();
  const downloaded = (track: Track) => !!ctx.get('offlineMusic')?.uri(track.ref);
  const choose = (options: readonly Track[]) =>
    preferredRecording(
      options,
      ctx.get('sourcePreferences')?.preferred(options),
      downloaded,
      isConnected !== false,
    );
  const playing = useSyncExternalStore(
    (notify) => {
      const stop = ctx.playback.subscribe(notify);
      return () => void stop();
    },
    () => {
      const state = ctx.playback.snapshot();
      return state.status === 'playing' && state.entry
        ? trackKey(state.entry.track.ref)
        : undefined;
    },
  );
  const search = useMemo(() => new AggregateSearch(requestPermission), [requestPermission]);
  const groups = useSyncExternalStore(search.subscribe, search.snapshot);

  useEffect(() => {
    setPicker(undefined);
    setPinned(undefined);
    search.update(query, sources);
  }, [search, query, sources]);
  useEffect(() => () => search.dispose(), [search]);
  const sections = useMemo(() => {
    const matches = pinned
      ? pinned.flatMap((key) =>
          groups.flatMap((group) => group.tracks.filter((t) => trackKey(t.ref) === key)),
        )
      : rankSearchMatches(query, groups);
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
      ? [{key: 'matches', title: '单曲', data: promoted}]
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
  }, [groups, query, savedTracks, pinned]);
  const sourceNames = useMemo(() => new Map(sources.map(({id, name}) => [id, name])), [sources]);
  return (
    <>
      <SectionList<ResultRow, ResultsSection>
        onScrollBeginDrag={() => {
          if (!pinned && sections[0]?.key === 'matches')
            setPinned(sections[0].data.map((item) => trackKey(item.track.ref)));
        }}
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
            {sections[0]?.key !== 'matches' && header}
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
          if (options) track = choose(options);
          const open = !!options && picker === options;
          const song = fromTrack(track);
          const subtitle = [track.artists.join(' / '), track.album].filter(Boolean).join(' · ');
          const duration = track.durationMs
            ? timeFormatter.parseTime(track.durationMs / 1000)
            : undefined;
          return (
            <MediaRow
              title={track.title}
              subtitle={subtitle}
              playing={
                (options ?? [track]).some((item) => playing === trackKey(item.ref))
                  ? true
                  : undefined
              }
              duration={options ? undefined : duration}
              trailing={
                !options && sources.length > 1
                  ? {
                      label: sourceNames.get(track.ref.sourceId) ?? '',
                      content: (
                        <SourceMark
                          id={track.ref.sourceId}
                          name={sourceNames.get(track.ref.sourceId) ?? ''}
                          size={17}
                        />
                      ),
                    }
                  : undefined
              }
              artwork={track.artwork ?? options?.find((option) => option.artwork)?.artwork}
              disclosure={
                options
                  ? {
                      label: options.length + ' 个来源',
                      onPress: () => setPicker(options),
                      expanded: open,
                    }
                  : undefined
              }
              onPress={() => void play(track)}
              onLongPress={() => showTrackActions({item: song})}
              onMorePress={() => showTrackDetails({song, api: song.api})}
              moreLabel={`${track.title}的更多操作`}
            />
          );
        }}
        renderSectionFooter={({section: {group, key}}) => {
          if (key === 'matches') return header ?? null;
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
      <FloatingSheet open={!!picker} close={() => setPicker(undefined)}>
        <ScrollView contentContainerStyle={{paddingHorizontal: 20, paddingBottom: 16, gap: 8}}>
          <View style={{flexDirection: 'row', alignItems: 'center'}}>
            <Text accessibilityRole="header" style={[styles.title, {flex: 1, color: colors.text}]}>
              播放来源
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="关闭"
              style={styles.more}
              onPress={() => setPicker(undefined)}
            >
              <Icon name="close" size={22} />
            </Pressable>
          </View>
          {picker?.map((option) => (
            <SourceOption
              key={trackKey(option.ref)}
              track={option}
              label={sourceNames.get(option.ref.sourceId) ?? option.ref.sourceId}
              status={
                downloaded(option)
                  ? '已下载'
                  : option.ref.sourceId === 'org.openrewind.local'
                    ? '设备文件'
                    : isConnected === false
                      ? '无网络连接'
                      : '待验证'
              }
              close={() => setPicker(undefined)}
              select={() => {
                setPicker(undefined);
                void play(option)
                  .then(() => {
                    const state = ctx.playback.snapshot();
                    if (
                      state.entry &&
                      trackKey(state.entry.track.ref) === trackKey(option.ref) &&
                      state.status === 'playing'
                    )
                      return ctx.get('sourcePreferences')?.remember(option);
                  })
                  .catch(ctx.rewindUi.reportError);
              }}
            />
          ))}
        </ScrollView>
      </FloatingSheet>
    </>
  );
}

function play(track: Track) {
  const song = fromTrack(track);
  return playTracks({song, tracks: [song], index: 0, api: song.api, type: 'insert'});
}

function SourceOption({
  track,
  label,
  status,
  select,
  close,
}: {
  track: Track;
  label: string;
  status: string;
  select(): void;
  close(): void;
}) {
  const themeColors = useDisplayColors();
  const styles = resolveStyles(themeColors);

  const song = fromTrack(track);
  const colors = themeColors;
  return (
    <View style={[styles.option, {borderColor: colors.hairline, backgroundColor: colors.bar}]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${locales.PLAY} · ${label} · ${track.title}`}
        onPress={select}
        style={({pressed}) => [styles.optionPlay, pressed && styles.pressed]}
      >
        <SourceMark id={track.ref.sourceId} name={label} size={19} />
        <View style={{flex: 1}}>
          <Text style={[styles.optionText, {color: colors.text}]}>{label}</Text>
          <Text style={[styles.subtitle, {color: colors.secondaryText}]} numberOfLines={2}>
            {[
              status,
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
        onPress={() => {
          close();
          showTrackDetails({song, api: song.api});
        }}
        style={({pressed}) => [styles.more, pressed && styles.pressed]}
      >
        <Icon name="dots-horizontal" size={18} color={colors.secondaryText} />
      </Pressable>
    </View>
  );
}

const resolveStyles = themedStyles((themeColors) =>
  StyleSheet.create({
    list: {paddingHorizontal: 20, paddingBottom: 20},
    title: {fontSize: 21, fontWeight: '700', paddingTop: 14, paddingBottom: 8},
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
    optionText: {fontSize: 16, fontWeight: '600'},
    more: {width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center'},
    pressed: {backgroundColor: themeColors.elevated},
  }),
);

// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useEffect, useState, type ReactNode} from 'react';
import {ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View} from 'react-native';
import type {Context} from '@openrewind/core';
import type {MusicSource, Track} from '@openrewind/music';
import EmptyState from '../../../shared/rewind-ui/components/EmptyState';
import MediaRow from '../../../shared/rewind-ui/components/MediaRow';
import {useDisplayColors} from '../../../shared/rewind-ui/theme/useDisplayColors';
import ArtworkShelf, {ShelfTile} from '../../../rewind-library/ArtworkShelf';
import {fromTrack} from '../../../shared/catalog-ui/services/cordisTracks';
import {showTrackDetails} from '../../../shared/rewind-ui/modals/commands';
import format from '../../../shared/rewind-ui/utils/timeFormatter';
import {errorMessage} from '../../../shared/rewind-ui/utils/types';
import {trackKey} from '../../../music-library';

export default function DeviceScope({
  ctx,
  source,
  header,
}: {
  ctx: Context;
  source: MusicSource;
  header: ReactNode;
}) {
  const colors = useDisplayColors();
  const [tracks, setTracks] = useState<readonly Track[]>();
  const [failure, setFailure] = useState<string>();
  const [attempt, refresh] = useState(0);
  useEffect(() => {
    const request = new AbortController();
    setFailure(undefined);
    void source.search('', {signal: request.signal}).then(
      (result) => {
        if (!request.signal.aborted) setTracks(result.tracks);
      },
      (error) => {
        if (!request.signal.aborted) setFailure(errorMessage(error));
      },
    );
    return () => request.abort();
  }, [attempt, source]);
  const play = (index: number, shuffle: boolean) => {
    if (!tracks?.length) return;
    ctx.queue.replace(tracks, index, {shuffle, contextTitle: source.name});
    void ctx.playback.play().catch(ctx.rewindUi.reportError);
  };
  const albums = new Map<string, Track>();
  for (const track of tracks ?? []) {
    const id = track.catalogTrack?.albumId;
    if (id && track.album && !albums.has(String(id))) albums.set(String(id), track);
    if (albums.size >= 12) break;
  }
  return (
    <FlatList
      data={tracks}
      keyExtractor={(track) => trackKey(track.ref)}
      ListHeaderComponent={
        <>
          {header}
          {!!tracks?.length && (
            <View style={styles.buttons}>
              <Pressable
                accessibilityRole="button"
                style={[styles.button, {backgroundColor: colors.accent}]}
                onPress={() => play(0, false)}
              >
                <Text style={{color: colors.onAccent}}>播放</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                style={[styles.button, {backgroundColor: colors.bar}]}
                onPress={() => play(Math.floor(Math.random() * tracks.length), true)}
              >
                <Text style={{color: colors.text}}>随机播放</Text>
              </Pressable>
            </View>
          )}
          {!!albums.size && (
            <View>
              <Text accessibilityRole="header" style={[styles.heading, {color: colors.text}]}>
                设备专辑
              </Text>
              <ArtworkShelf>
                {[...albums].map(([id, track]) => (
                  <ShelfTile
                    key={id}
                    title={track.album!}
                    subtitle={track.artists.join(' / ')}
                    artwork={track.artwork}
                    onPress={() =>
                      ctx.rewindUi.navigate('AlbumPage', {
                        sourceId: source.id,
                        id,
                        title: track.album,
                        artwork: track.artwork,
                      })
                    }
                  />
                ))}
              </ArtworkShelf>
            </View>
          )}
          <View style={styles.section}>
            <Text accessibilityRole="header" style={[styles.heading, {color: colors.text}]}>
              设备曲目{tracks ? ' · ' + tracks.length : ''}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => refresh((value) => value + 1)}
              style={styles.refresh}
            >
              <Text style={{color: colors.accent}}>刷新</Text>
            </Pressable>
          </View>
        </>
      }
      ListEmptyComponent={
        failure ? (
          <Text accessibilityRole="alert" style={[styles.empty, {color: colors.danger}]}>
            {failure}
          </Text>
        ) : tracks ? (
          <EmptyState
            icon="headphones"
            title="设备上暂无音频"
            description="存入音频文件后可点右上角刷新；本地 MIDI 文件可搭配独立后端播放。"
          />
        ) : (
          <ActivityIndicator color={colors.accent} />
        )
      }
      renderItem={({item, index}) => (
        <View style={styles.track}>
          <MediaRow
            title={item.title}
            artwork={item.artwork}
            subtitle={[item.artists.join(' / '), item.album].filter(Boolean).join(' · ')}
            duration={
              item.durationMs === undefined ? undefined : format.parseTime(item.durationMs / 1000)
            }
            onPress={() => play(index, false)}
            onMorePress={() => showTrackDetails({song: fromTrack(item)})}
          />
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  buttons: {paddingHorizontal: 20, flexDirection: 'row', gap: 8, paddingVertical: 12},
  button: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
  },
  section: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'},
  heading: {
    paddingHorizontal: 20,
    paddingVertical: 8,
    fontSize: 20,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  refresh: {paddingHorizontal: 20, minHeight: 44, justifyContent: 'center'},
  empty: {padding: 24, textAlign: 'center'},
  track: {paddingHorizontal: 20},
});

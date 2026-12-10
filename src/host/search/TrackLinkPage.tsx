// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {themedStyles, useDisplayColors} from '../shared/rewind-ui/theme/useDisplayColors';
import {useEffect, useRef, useState, useSyncExternalStore} from 'react';
import {ActivityIndicator, Pressable, StyleSheet, View} from 'react-native';
import type {Track} from '@openrewind/music';
import {Icon, PageContainer, TextButton} from '../shared/rewind-ui/components';
import Artwork from '../shared/rewind-ui/components/Artwork';
import Text from '../shared/rewind-ui/components/Text';
import {getContext} from '../shared/rewind-ui/runtime';
import type {ScreenProps} from '../shared/rewind-ui/navigation/types';
import {sharedUrl} from '../shared/catalog-ui/services/sharedSongLink';
import {errorMessage} from '../shared/rewind-ui/utils/types';
import {collectTracks} from '../shared/rewind-ui/modals/commands';
import {insertQueueTracks} from '../shared/rewind-ui/player/commands';
import {collectDestinations} from '../playlists/destinations';
import {useOptionalService} from '../shared/rewind-ui/useOptionalService';
import locales from '../shared/rewind-ui/locales';

type Result = {track: Track; source: string} | {error: string; canRetry?: boolean};

export default function TrackLinkPage({route, navigation}: ScreenProps<'TrackLink'>) {
  const themeColors = useDisplayColors();
  const styles = resolveStyles(themeColors);

  const ctx = getContext();
  const colors = themeColors;
  const sources = useSyncExternalStore(
    (notify) => {
      const stop = ctx.sources.subscribe(notify);
      return () => void stop();
    },
    () => ctx.sources.list(),
  );
  const {text} = route.params;
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result>();
  const [playing, setPlaying] = useState(false);
  const [playError, setPlayError] = useState<string>();
  const pendingPlay = useRef(false);
  const playback = useOptionalService(ctx, 'playback');
  const queue = useOptionalService(ctx, 'queue');
  const playlistStore = useOptionalService(ctx, 'playlists');
  const canInsert = useSyncExternalStore(
    (notify) => {
      const stop = queue?.subscribe(notify);
      return () => void stop?.();
    },
    () => !!queue?.snapshot().currentId,
  );
  const track = result && 'track' in result ? result.track : undefined;
  const canCollect =
    track && (playlistStore || collectDestinations(ctx, track.ref.sourceId).length > 0);
  useEffect(() => {
    const request = new AbortController();
    const url = sharedUrl(text);
    setResult(undefined);
    setPlayError(undefined);
    if (!url) {
      setResult({error: '未找到歌曲链接'});
      return;
    }
    void (async () => {
      for (const source of sources) {
        const track = await source.resolveLink?.(url, {signal: request.signal});
        request.signal.throwIfAborted();
        if (!track) continue;
        if (track.ref.sourceId !== source.id) throw new Error('音源返回了其他来源的歌曲');
        setResult({track, source: source.name});
        return;
      }
      setResult({error: '已启用的音源无法识别这个歌曲链接'});
    })().catch((error: unknown) => {
      if (!request.signal.aborted) setResult({error: errorMessage(error), canRetry: true});
    });
    return () => request.abort();
  }, [text, sources, attempt]);
  const play = async (track: Track) => {
    if (pendingPlay.current || !playback || !ctx.sources.get(track.ref.sourceId)) return;
    pendingPlay.current = true;
    setPlaying(true);
    setPlayError(undefined);
    try {
      await playback.playTrack(track);
    } catch (error) {
      setPlayError(errorMessage(error));
    } finally {
      pendingPlay.current = false;
      setPlaying(false);
    }
  };
  return (
    <PageContainer title="歌曲链接" goBack={navigation.goBack} largeTitle>
      <View style={styles.content}>
        {!result ? (
          <ActivityIndicator accessibilityLabel="正在读取歌曲" color={themeColors.accent} />
        ) : 'track' in result ? (
          <>
            <View style={styles.track}>
              <Artwork uri={result.track.artwork} style={styles.cover} iconSize={26} />
              <View style={styles.trackText}>
                <Text accessibilityRole="header" style={styles.title}>
                  {result.track.title}
                </Text>
                <Text style={styles.byline}>
                  {[result.track.artists.join(' / '), result.track.album, result.source]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              </View>
            </View>
            <View style={styles.actions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={locales.PLAY}
                accessibilityState={{disabled: !playback || playing, busy: playing}}
                disabled={!playback || playing}
                onPress={() => void play(result.track)}
                style={({pressed}) => [
                  styles.action,
                  styles.primary,
                  {backgroundColor: colors.accent},
                  (pressed || playing || !playback) && styles.dimmed,
                ]}
              >
                {playing ? (
                  <ActivityIndicator color={colors.onAccent} />
                ) : (
                  <Icon name="play" color={colors.onAccent} />
                )}
              </Pressable>
              {playback && canInsert && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={locales.ADD_TO_QUEUE}
                  disabled={playing}
                  onPress={() => {
                    setPlayError(undefined);
                    void insertQueueTracks(ctx, [result.track]).catch((error: unknown) =>
                      setPlayError(errorMessage(error)),
                    );
                  }}
                  style={({pressed}) => [
                    styles.action,
                    {backgroundColor: colors.bar},
                    (pressed || playing) && styles.dimmed,
                  ]}
                >
                  <Icon name="skip-next" color={colors.text} />
                </Pressable>
              )}
              {!!canCollect && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={locales.ADD_TO_MIX}
                  onPress={() => collectTracks({tracks: [result.track]})}
                  style={({pressed}) => [
                    styles.action,
                    {backgroundColor: colors.bar},
                    pressed && styles.dimmed,
                  ]}
                >
                  <Icon name="playlist-plus" color={colors.text} />
                </Pressable>
              )}
            </View>
            {playError && (
              <Text accessibilityRole="alert" style={styles.error}>
                {playError}
              </Text>
            )}
          </>
        ) : (
          <>
            <Text accessibilityRole="alert" style={styles.error}>
              {result.error}
            </Text>
            {result.canRetry && <TextButton text="重试" onPress={() => setAttempt(attempt + 1)} />}
          </>
        )}
      </View>
    </PageContainer>
  );
}

const resolveStyles = themedStyles((themeColors) =>
  StyleSheet.create({
    content: {paddingHorizontal: 20, paddingVertical: 12, gap: 12},
    track: {flexDirection: 'row', alignItems: 'center', gap: 14},
    cover: {width: 64, height: 64, borderRadius: 8},
    trackText: {flex: 1, gap: 4},
    title: {fontSize: 19, fontWeight: '700'},
    byline: {color: themeColors.secondaryText, fontSize: 14},
    actions: {flexDirection: 'row', gap: 10},
    action: {
      minHeight: 48,
      minWidth: 48,
      justifyContent: 'center',
      alignItems: 'center',
      borderRadius: 24,
    },
    primary: {flexGrow: 1},
    dimmed: {opacity: 0.7},
    error: {color: themeColors.danger},
  }),
);

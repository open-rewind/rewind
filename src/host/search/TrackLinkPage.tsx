// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useEffect, useState, useSyncExternalStore} from 'react';
import {ActivityIndicator, Pressable, StyleSheet, View} from 'react-native';
import type {Track} from '@openrewind/music';
import {PageContainer, TextButton} from '../shared/rewind-ui/components';
import Artwork from '../shared/rewind-ui/components/Artwork';
import Text from '../shared/rewind-ui/components/Text';
import {palette} from '../shared/rewind-ui/theme/constants';
import {useDisplayColors} from '../shared/rewind-ui/theme/useDisplayColors';
import {getContext} from '../shared/rewind-ui/runtime';
import type {ScreenProps} from '../shared/rewind-ui/navigation/types';
import {sharedUrl} from '../shared/catalog-ui/services/sharedSongLink';
import {errorMessage} from '../shared/rewind-ui/utils/types';

type Result = {track: Track; source: string} | {error: string; canRetry?: boolean};

export default function TrackLinkPage({route, navigation}: ScreenProps<'TrackLink'>) {
  const ctx = getContext();
  const colors = useDisplayColors();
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
    if (playing || !ctx.sources.get(track.ref.sourceId)) return;
    setPlaying(true);
    setPlayError(undefined);
    try {
      await ctx.playback.playTrack(track);
    } catch (error) {
      setPlayError(errorMessage(error));
    } finally {
      setPlaying(false);
    }
  };
  return (
    <PageContainer title="歌曲链接" goBack={navigation.goBack} largeTitle>
      <View style={styles.content}>
        {!result ? (
          <ActivityIndicator accessibilityLabel="正在读取歌曲" color={palette.accent} />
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
            <Pressable
              accessibilityRole="button"
              accessibilityState={{disabled: playing, busy: playing}}
              disabled={playing}
              onPress={() => void play(result.track)}
              style={({pressed}) => [
                styles.play,
                {backgroundColor: colors.accent},
                (pressed || playing) && styles.dimmed,
              ]}
            >
              <Text style={styles.playLabel}>{playing ? '正在准备' : '播放'}</Text>
            </Pressable>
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

const styles = StyleSheet.create({
  content: {paddingHorizontal: 20, paddingVertical: 12, gap: 12},
  track: {flexDirection: 'row', alignItems: 'center', gap: 14},
  cover: {width: 64, height: 64, borderRadius: 8},
  trackText: {flex: 1, gap: 4},
  title: {fontSize: 19, fontWeight: '700'},
  byline: {color: palette.secondaryText, fontSize: 14},
  play: {
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 24,
  },
  playLabel: {color: palette.onAccent, fontWeight: '700'},
  dimmed: {opacity: 0.7},
  error: {color: palette.danger},
});

// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useEffect, useMemo, useRef, useState} from 'react';
import {
  ActivityIndicator,
  NativeModules,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import {FloatingSheet} from '@openrewind/core/ui';
import type {LyricRow, Track} from '@openrewind/music';
import {fromTrack} from '../../shared/catalog-ui/services/cordisTracks';
import {extractFullInfo} from '../../shared/catalog-ui/services/trackInfo';
import Artwork from '../../shared/rewind-ui/components/Artwork';
import Icon from '../../shared/rewind-ui/components/Icon';
import locales from '../../shared/rewind-ui/locales';
import {useArtworkColor} from '../../shared/rewind-ui/theme/useArtworkColor';
import {artworkSurface} from '../../shared/rewind-ui/theme/artworkColors';
import {errorMessage} from '../../shared/rewind-ui/utils/types';
import LyricDataSource from '../player/LyricDataSource';
import VirtualLyricList from '../player/VirtualLyricList';
import lyrics from '../player/lyrics';
import {currentLyricIndex} from '../player/lyricPosition';
import {lyricLimit, selectLyrics, shareableLine, type Selection} from '../player/lyricSelection';

export interface LyricShare {
  track: Track;
  rows?: LyricRow[];
  seconds?: number;
  index?: number;
}

const cards = NativeModules.RewindArtwork as {
  createLyricCard(
    title: string,
    artist: string,
    lyrics: string,
    cover: string | null,
    start: string,
    end: string,
  ): Promise<string>;
  shareLyricCard(name: string): Promise<void>;
};

export default function ShareLyricsSheet({
  request,
  matchDeviceLyrics,
  close,
  highContrast,
}: {
  request: LyricShare;
  matchDeviceLyrics?: boolean;
  close(): void;
  highContrast: boolean;
}) {
  const {track, rows, seconds, index} = request;
  const {height} = useWindowDimensions();
  const [loaded, setLoaded] = useState(rows);
  const [failure, setFailure] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [selection, setSelection] = useState<Selection>();
  const [overflow, setOverflow] = useState(false);
  const [cover, setCover] = useState<string>();
  const {swatches, onArtworkLoad} = useArtworkColor(track.artwork);
  const start = artworkSurface(false, swatches?.[0] ?? '#955570');
  const end = artworkSurface(false, swatches?.[1] ?? '#42334b', 'bar');
  const artist = track.artists.join(' / ');
  const list = useRef<VirtualLyricList<string>>(null);
  const active = useRef(false);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  useEffect(() => {
    if (rows) return;
    const controller = new AbortController();
    const songItem = fromTrack(track);
    const obj = extractFullInfo(songItem);
    setFailure(undefined);
    void lyrics
      .getLyric({api: obj.api, obj, songItem, signal: controller.signal, matchDeviceLyrics})
      .then(
        (result) => {
          if (!controller.signal.aborted) setLoaded(result.lyric);
        },
        (error) => {
          if (!controller.signal.aborted) setFailure(errorMessage(error));
        },
      );
    return () => controller.abort();
  }, [track, rows, attempt, matchDeviceLyrics]);
  const {source, initial} = useMemo(() => {
    const selected = index ?? (seconds != null ? currentLyricIndex(loaded ?? null, seconds) : null);
    const lines: string[] = [];
    let initial: number | undefined;
    loaded?.forEach((row, i) => {
      const text = shareableLine(row);
      if (!text) return;
      if (selected === i) initial = lines.length;
      lines.push(text);
    });
    return {source: new LyricDataSource(lines, (_, i) => String(i)), initial};
  }, [loaded, index, seconds]);
  useEffect(() => {
    if (initial == null) return;
    const first = selectLyrics(source.data, initial);
    if (first === 'overflow') setOverflow(true);
    else setSelection(first);
    list.current?.scrollToIndex({index: initial, animated: false});
  }, [initial, source]);

  function choose(i: number) {
    const next = selectLyrics(source.data, i, selection);
    setOverflow(next === 'overflow');
    setFailure(undefined);
    if (next !== 'overflow') setSelection(next);
  }
  async function share() {
    if (!selection || busy) return;
    setBusy(true);
    setFailure(undefined);
    try {
      const name = await cards.createLyricCard(
        track.title,
        artist,
        selection.text,
        cover ?? null,
        start,
        end,
      );
      if (active.current) await cards.shareLyricCard(name);
    } catch (error) {
      if (active.current) setFailure(errorMessage(error));
    } finally {
      if (active.current) setBusy(false);
    }
  }
  return (
    <FloatingSheet
      open
      dark
      close={close}
      background={
        <LinearGradient
          colors={highContrast ? ['#000', '#000'] : [start, end]}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />
      }
    >
      <View style={[styles.panel, {height: height * 0.78}]}>
        <View style={styles.header}>
          <Pressable accessibilityRole="button" onPress={close} style={styles.action}>
            <Text style={styles.cancel}>{locales.CANCEL}</Text>
          </Pressable>
          <Text accessibilityRole="header" style={styles.title}>
            {locales.SHARE_LYRICS}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={locales.SHARE}
            accessibilityState={{busy, disabled: !selection || busy}}
            disabled={!selection || busy}
            onPress={() => void share()}
            style={styles.action}
          >
            {busy ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={[styles.title, !selection && styles.dim]}>{locales.SHARE}</Text>
            )}
          </Pressable>
        </View>
        <View style={styles.song}>
          <Artwork
            uri={track.artwork}
            style={styles.art}
            onLoad={(uri) => {
              setCover(uri);
              onArtworkLoad(uri);
            }}
          />
          <View style={styles.details}>
            <Text numberOfLines={1} style={styles.title}>
              {track.title}
            </Text>
            {!!artist && (
              <Text numberOfLines={1} style={styles.artist}>
                {artist}
              </Text>
            )}
          </View>
        </View>
        {source.size() ? (
          <>
            <VirtualLyricList
              ref={list}
              style={styles.list}
              dataSource={source}
              extraData={selection}
              contentContainerStyle={styles.content}
              renderItem={({item, index: i}) => {
                const checked = !!selection && i >= selection.first && i <= selection.last;
                return (
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityState={{checked}}
                    disabled={busy}
                    onPress={() => choose(i)}
                    style={({pressed}) => [
                      styles.line,
                      checked && styles.selected,
                      i === selection?.first && styles.first,
                      i === selection?.last && styles.last,
                      pressed && styles.dim,
                    ]}
                  >
                    <Text style={[styles.words, !checked && !highContrast && styles.muted]}>
                      {item}
                    </Text>
                    {checked && <Icon name="check" color="#fff" size={22} />}
                  </Pressable>
                );
              }}
            />
            <View style={styles.footer}>
              <Text style={styles.error} accessibilityLiveRegion="polite">
                {failure ?? (overflow ? '最多选择 150 个字符' : '')}
              </Text>
              <Text style={styles.artist}>
                {selection?.count ?? 0} / {lyricLimit}
              </Text>
            </View>
          </>
        ) : (
          <View style={styles.empty}>
            {failure ? (
              <>
                <Text style={styles.cancel}>{failure}</Text>
                <Pressable
                  style={styles.action}
                  accessibilityRole="button"
                  onPress={() => setAttempt((v) => v + 1)}
                >
                  <Text style={styles.title}>重试</Text>
                </Pressable>
              </>
            ) : loaded ? (
              <Text style={styles.cancel}>暂无可分享的歌词</Text>
            ) : (
              <ActivityIndicator color="#fff" accessibilityLabel="正在加载歌词" />
            )}
          </View>
        )}
      </View>
    </FloatingSheet>
  );
}
const styles = StyleSheet.create({
  panel: {flexShrink: 1},
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  action: {minHeight: 48, minWidth: 68, alignItems: 'center', justifyContent: 'center'},
  title: {color: '#fff', fontSize: 17, fontWeight: '700'},
  cancel: {color: '#fff', fontSize: 16},
  dim: {opacity: 0.4},
  song: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    paddingHorizontal: 22,
    paddingTop: 8,
    paddingBottom: 18,
  },
  art: {width: 52, height: 52, borderRadius: 8},
  details: {flex: 1, gap: 4},
  artist: {color: '#ffffffca', fontSize: 14},
  list: {flex: 1},
  content: {paddingHorizontal: 12, paddingVertical: 10},
  line: {
    flexDirection: 'row',
    paddingHorizontal: 14,
    paddingVertical: 13,
    minHeight: 52,
    alignItems: 'center',
    gap: 8,
  },
  words: {color: '#fff', fontSize: 22, fontWeight: '700', flex: 1},
  muted: {color: '#ffffffab'},
  selected: {backgroundColor: '#ffffff26'},
  first: {borderTopLeftRadius: 14, borderTopRightRadius: 14},
  last: {borderBottomLeftRadius: 14, borderBottomRightRadius: 14},
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 22,
    paddingVertical: 12,
  },
  error: {flex: 1, color: '#ffceca', fontSize: 14},
  empty: {flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24},
});

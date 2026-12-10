// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import React, {useContext, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {
  AccessibilityInfo,
  Pressable,
  StyleSheet,
  View,
  useColorScheme,
  useWindowDimensions,
  type Animated as NativeAnimated,
} from 'react-native';
import Animated, {
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import {Icon} from '../../shared/rewind-ui/components';
import Artwork from '../../shared/rewind-ui/components/Artwork';
import Text from '../../shared/rewind-ui/components/Text';
import {extractFullInfo} from '../../shared/catalog-ui/services/trackInfo';
import {artworkSurface, contrastRatio} from '../../shared/rewind-ui/theme/artworkColors';
import {useArtworkColor} from '../../shared/rewind-ui/theme/useArtworkColor';
import {motion, ReducedMotionContext} from '../../shared/rewind-ui/theme/motion';
import parseArtist from '../../shared/rewind-ui/utils/parseArtist';
import locales from '../../shared/rewind-ui/locales';
import type {PlayerProps, PlayerState, QueueSnapshot} from '../../shared/rewind-ui/player/types';
import ControlIcon from './ControlIcon';
import LyricsView from './LyricsView';
import MiniPlayer from './MiniPlayer';
import PlaybackControls from './PlaybackControls';
import type {PlaybackPosition} from './PlayerPresentation';
import type {PlayerDrag} from './PlayerSheet';
import type Player from './index';
import buttons from './buttons';

interface Props {
  highContrast: boolean;
  expanded: boolean;
  keyboardVisible: boolean;
  playback: PlayerState;
  position: PlaybackPosition;
  queue: Pick<QueueSnapshot, 'tracks' | 'songItemInfo'> & {playingIndex: number};
  actions: Player['actions'];
  favoriteControl: React.ReactNode;
  queueOpen: boolean;
  queueView: React.ReactNode;
  onArtist?: () => void;
  onComments?: () => void;
  progress: SharedValue<number>;
  drag: PlayerDrag;
  lyricProgress: NativeAnimated.Value;
  lyric: PlayerProps['lyric'];
  hasTrans: boolean;
}

export function MiniPlayerView({
  playback,
  queue,
  actions,
  restoreFocus,
}: Pick<Props, 'playback' | 'queue' | 'actions'> & {restoreFocus: boolean}) {
  const uri = extractFullInfo(queue.tracks[queue.playingIndex]).img;
  const {swatch, onArtworkLoad} = useArtworkColor(uri);
  const light = useColorScheme() === 'light';
  return (
    <MiniPlayer
      restoreFocus={restoreFocus}
      playingIndex={queue.playingIndex}
      tracks={queue.tracks}
      changeSong={actions.changeSong}
      playerOpen={actions.open}
      previousIndex={playback.previousIndex}
      nextIndex={playback.nextIndex}
      playState={playback.playState}
      togglePlay={actions.togglePlay}
      loadState={playback.loadState}
      onNowPlaying={actions.showQueue}
      onArtworkLoad={onArtworkLoad}
      tint={artworkSurface(light, swatch, 'bar')}
      playbackError={playback.playbackError}
      unknown={playback.isFM}
      currentMiniLyric={playback.queueFeedback}
    />
  );
}

function coverGradient(swatch?: string): string[] {
  if (!swatch || !/^#[0-9a-f]{6}$/i.test(swatch)) return ['#414049', '#26242a', '#17161c'];
  const rgb = [1, 3, 5].map((offset) => Number.parseInt(swatch.slice(offset, offset + 2), 16));
  return [0.92, 0.76, 0.55].map((weight) => {
    let hex: string;
    do {
      hex =
        '#' +
        rgb
          .map((value) =>
            Math.round(23 + (value - 23) * weight)
              .toString(16)
              .padStart(2, '0'),
          )
          .join('');
      weight *= 0.85;
    } while (contrastRatio('#d7d3d8', hex) < 4.5);
    return hex;
  });
}

export default function PlayerView({
  playback,
  position,
  queue,
  actions,
  favoriteControl,
  progress,
  drag,
  queueOpen,
  queueView,
  onArtist,
  onComments,
  lyricProgress,
  lyric,
  hasTrans,
  highContrast,
  expanded,
  keyboardVisible,
}: Props) {
  const insets = useSafeAreaInsets();
  const {width, height} = useWindowDimensions();
  const landscape = width > height && width >= 550;
  const hideTransport = queueOpen && keyboardVisible;
  const handle = useRef<React.ComponentRef<typeof View>>(null);
  useEffect(() => {
    if (!expanded) return;
    let active = true;
    void AccessibilityInfo.isScreenReaderEnabled().then((enabled) => {
      if (enabled && active && handle.current)
        AccessibilityInfo.sendAccessibilityEvent(handle.current, 'focus');
    });
    return () => {
      active = false;
    };
  }, [expanded]);
  const {swatch, onArtworkLoad} = useArtworkColor(playback.url);
  const colors = useMemo(
    () => (highContrast ? ['#101010', '#101010'] : coverGradient(swatch)),
    [highContrast, swatch],
  );
  const reduced = useContext(ReducedMotionContext);
  const [stage, setStage] = useState({width, height: Math.max(1, height - 330)});
  const miniCover = queueOpen || playback.showLyric;
  const thumbnail = useSharedValue(Number(miniCover));
  const [thumbnailY, setThumbnailY] = useState(31);
  useLayoutEffect(() => {
    const target = Number(miniCover);
    thumbnail.set(reduced ? target : withTiming(target, {duration: motion.panel}));
    return () => cancelAnimation(thumbnail);
  }, [thumbnail, miniCover, reduced]);
  const coverSize = Math.max(1, Math.min(stage.width * 0.87, stage.height, 484));
  const playing = playback.playState === 'playing';
  const coverScale = useSharedValue(playing ? 1 : 0.75 / 0.87);
  useLayoutEffect(() => {
    const target = playing ? 1 : 0.75 / 0.87;
    coverScale.set(reduced ? target : withTiming(target, {duration: motion.panel}));
    return () => cancelAnimation(coverScale);
  }, [playing, reduced, coverScale]);
  const centerX = insets.left + stage.width / 2;
  const centerY = insets.top + HANDLE_HEIGHT + stage.height / 2;
  const startX = 43 - centerX;
  const startY = 32 - centerY;
  const thumbnailX = insets.left + 51 - centerX;
  const thumbnailOffsetY = insets.top + HANDLE_HEIGHT + thumbnailY - centerY;
  const artworkStyle = useAnimatedStyle(() => {
    const open = reduced ? 1 : progress.get();
    const compact = thumbnail.get();
    const scale = interpolate(compact, [0, 1], [coverScale.get(), 54 / coverSize]);
    return {
      transform: [
        {translateX: startX * (1 - open) + open * compact * thumbnailX},
        {translateY: startY * (1 - open) + open * compact * thumbnailOffsetY},
        {scale: interpolate(open, [0, 1], [42 / coverSize, scale])},
      ],
    };
  });
  const {song, singer} = queue.songItemInfo;
  const entryId = queue.tracks[queue.playingIndex]?.queueEntryId;
  const transportStyle = useAnimatedStyle(() => ({
    opacity: reduced ? 1 : interpolate(progress.get(), [0.35, 1], [0, 1], 'clamp'),
  }));
  const metadata = (
    <View collapsable={false} style={[styles.track, miniCover && styles.smallTrack]}>
      {miniCover && (
        <View
          style={styles.thumbnail}
          onLayout={({nativeEvent: {layout}}) => setThumbnailY(layout.y + layout.height / 2)}
        />
      )}
      <View style={styles.trackText}>
        <Text
          accessibilityRole="header"
          numberOfLines={landscape ? 1 : 2}
          style={[styles.title, miniCover && styles.compactTitle]}
        >
          {song}
        </Text>
        {onArtist ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${locales.ARTIST} · ${parseArtist(singer)}`}
            onPress={onArtist}
            style={({pressed}) => [styles.artistLink, pressed && styles.artistPressed]}
          >
            <Text numberOfLines={1} style={[styles.artist, styles.artistName]}>
              {parseArtist(singer)}
            </Text>
            <Icon name="chevron-right" color="#e8e5e9" size={16} />
          </Pressable>
        ) : (
          <Text numberOfLines={1} style={styles.artist}>
            {parseArtist(singer)}
          </Text>
        )}
      </View>
      {favoriteControl}
      <ControlIcon
        accessibilityLabel="更多播放操作"
        name={buttons.MORE.name}
        color="#fff"
        size={26}
        onPress={actions.detail}
      />
    </View>
  );
  const stageContent = (
    <View
      collapsable={false}
      style={styles.stage}
      onLayout={({nativeEvent: {layout}}) => {
        if (!miniCover) {
          const {width, height} = layout;
          setStage((previous) =>
            previous.width === width && previous.height === height ? previous : {width, height},
          );
        }
      }}
    >
      {queueOpen ? (
        queueView
      ) : playback.showLyric ? (
        <LyricsView
          animatedOpacity={lyricProgress}
          lyric={lyric}
          hasTrans={hasTrans}
          playState={playback.playState}
          position={position}
          onTap={actions.toggleLyric}
          seekTo={actions.seek}
          highContrast={highContrast}
          reducedMotion={reduced}
          showTrans={playback.showTrans}
          changeShowTrans={actions.toggleTranslation}
          changeFontSize={actions.changeFontSize}
          lyricFontSize={playback.lyricFontSize}
          getLyricIndex={actions.getLyricIndex}
        />
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="显示歌词"
          onPress={actions.toggleLyric}
          onLongPress={actions.detail}
          style={{width: coverSize, height: coverSize}}
        />
      )}
    </View>
  );
  return (
    <LinearGradient
      colors={colors}
      style={[
        styles.container,
        {
          paddingTop: insets.top,
          paddingBottom: insets.bottom,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        },
      ]}
    >
      {drag(
        <View collapsable={false}>
          <Pressable
            ref={handle}
            accessibilityRole="button"
            accessibilityLabel="收起播放器"
            onPress={actions.close}
            style={styles.handle}
          >
            <View style={styles.grip} />
          </Pressable>
        </View>,
      )}
      <View style={[styles.body, landscape && styles.columns]}>
        <View style={styles.body}>
          {miniCover && drag(metadata)}
          {miniCover ? stageContent : drag(stageContent)}
        </View>
        {!hideTransport && (
          <Animated.View
            style={[
              {paddingBottom: height < 580 ? 0 : 8},
              landscape && styles.landscapeTransport,
              transportStyle,
            ]}
          >
            {!miniCover && metadata}
            {!!playback.playbackError && (
              <Text accessibilityLiveRegion="polite" style={styles.error} numberOfLines={2}>
                {playback.playbackError}
              </Text>
            )}
            <View style={styles.transport}>
              <PlaybackControls
                entryId={entryId}
                duration={playback.duration}
                position={position}
                slidingStart={() => actions.slidingStart(entryId)}
                slidingEnd={(value) => actions.slidingEnd(value, entryId)}
                playState={playback.playState}
                changeSong={actions.changeSong}
                togglePlay={actions.togglePlay}
                loadState={playback.loadState}
              />
            </View>
            <View style={styles.secondaryActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={locales.LYRIC}
                accessibilityState={{selected: playback.showLyric && !queueOpen}}
                onPress={actions.toggleLyric}
                style={styles.action}
              >
                <View style={playback.showLyric && !queueOpen && styles.selected}>
                  <Icon name="text-box-outline" color="#fff" size={24} />
                </View>
              </Pressable>
              {onComments && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={locales.COMMENT}
                  onPress={onComments}
                  style={styles.action}
                >
                  <Icon name="comment-text-outline" color="#fff" size={24} />
                </Pressable>
              )}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="播放队列"
                accessibilityState={{selected: queueOpen}}
                onPress={actions.showQueue}
                style={styles.action}
              >
                <View style={queueOpen && styles.selected}>
                  <Icon name="format-list-bulleted" color="#fff" size={26} />
                </View>
              </Pressable>
            </View>
          </Animated.View>
        )}
      </View>
      <Animated.View
        pointerEvents="none"
        importantForAccessibility="no-hide-descendants"
        style={[
          {
            position: 'absolute',
            left: centerX - coverSize / 2,
            top: centerY - coverSize / 2,
          },
          artworkStyle,
        ]}
      >
        <Artwork
          uri={playback.url}
          onLoad={onArtworkLoad}
          iconSize={56}
          style={{width: coverSize, height: coverSize, borderRadius: 10}}
        />
      </Animated.View>
    </LinearGradient>
  );
}
const HANDLE_HEIGHT = 48;
const styles = StyleSheet.create({
  container: {flex: 1},
  body: {flex: 1, minWidth: 0, minHeight: 0},
  columns: {flexDirection: 'row'},
  landscapeTransport: {flex: 1, minWidth: 0, justifyContent: 'center'},
  handle: {height: HANDLE_HEIGHT, alignItems: 'center', justifyContent: 'center'},
  grip: {width: 34, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.55)'},
  stage: {flex: 1, minHeight: 0, justifyContent: 'center', alignItems: 'center'},
  track: {flexDirection: 'row', alignItems: 'center', paddingHorizontal: 24, paddingVertical: 8},
  smallTrack: {paddingVertical: 4},
  thumbnail: {width: 54, height: 54, borderRadius: 6, marginRight: 10},
  trackText: {flex: 1, gap: 2},
  title: {fontSize: 22, fontWeight: '700', color: '#fff'},
  compactTitle: {fontSize: 17},
  artist: {color: '#e8e5e9', fontSize: 16},
  artistLink: {minHeight: 48, flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start'},
  artistName: {flexShrink: 1},
  artistPressed: {opacity: 0.7},
  error: {color: '#fff', marginHorizontal: 28, fontSize: 14},
  transport: {paddingHorizontal: 25},
  secondaryActions: {flexDirection: 'row', justifyContent: 'space-evenly', minHeight: 48},
  action: {height: 48, width: 58, justifyContent: 'center', alignItems: 'center'},
  selected: {backgroundColor: 'rgba(255,255,255,0.24)', borderRadius: 8, padding: 3},
});

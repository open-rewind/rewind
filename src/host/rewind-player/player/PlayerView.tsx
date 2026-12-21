// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {GestureDetector, usePanGesture} from 'react-native-gesture-handler';
import {scheduleOnRN} from 'react-native-worklets';
import {DisplayThemeContext} from '@openrewind/core';
import React, {
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  AccessibilityInfo,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
  type Animated as NativeAnimated,
} from 'react-native';
import Animated, {
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {Icon} from '../../shared/rewind-ui/components';
import Artwork from '../../shared/rewind-ui/components/Artwork';
import Text from '../../shared/rewind-ui/components/Text';
import {extractFullInfo} from '../../shared/catalog-ui/services/trackInfo';
import {artworkSurface, displayColors} from '../../shared/rewind-ui/theme/artworkColors';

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
import AmbientArtwork from './AmbientArtwork';
import {currentLyricIndex} from './lyricPosition';
import {shareableLine} from './lyricSelection';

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
  origin: string;
  canSwitch: boolean;
  provenance: string;
  onProvenance(): void;
  matchedSource?: string;
  progress: SharedValue<number>;
  drag: PlayerDrag;
  lyricProgress: NativeAnimated.Value;
  lyric: PlayerProps['lyric'];
  hasTrans: boolean;
}

const noPosition = () => () => {};
export function MiniPlayerView({
  lyric,
  playback,
  queue,
  actions,
  restoreFocus,
  position,
  canSwitch,
}: Pick<Props, 'playback' | 'queue' | 'actions' | 'position' | 'canSwitch' | 'lyric'> & {
  restoreFocus: boolean;
}) {
  const uri = extractFullInfo(queue.tracks[queue.playingIndex]).img;
  const {swatch, onArtworkLoad} = useArtworkColor(uri);
  const follow =
    restoreFocus &&
    playback.playState === 'playing' &&
    !!lyric?.length &&
    !playback.playbackError &&
    !playback.queueFeedback;
  const index = useSyncExternalStore(follow ? position.subscribe : noPosition, () =>
    follow ? currentLyricIndex(lyric, position.snapshot()) : null,
  );
  const line =
    index != null && lyric && !queue.tracks[queue.playingIndex].mainTrackId
      ? shareableLine(lyric[index])
      : undefined;
  const colors = displayColors(false);
  return (
    <View style={[styles.mini, {backgroundColor: artworkSurface(false, swatch)}]}>
      <DisplayThemeContext.Provider value={colors}>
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

          playbackError={playback.playbackError}
          unknown={playback.isFM}
          currentMiniLyric={playback.queueFeedback ?? line}
          onSwitch={playback.playbackError && canSwitch ? actions.switchSource : undefined}
        />
      </DisplayThemeContext.Provider>
      <MiniProgress position={position} duration={playback.duration} accent="#fff" />
    </View>
  );
}

function MiniProgress({
  position,
  duration,
  accent,
}: {
  position: PlaybackPosition;
  duration: number;
  accent: string;
}) {
  const seconds = useSyncExternalStore(position.subscribe, position.snapshot);
  const progress = duration > 0 ? Math.max(0, Math.min(1, seconds / duration)) : 0;
  return (
    <View pointerEvents="none" style={styles.miniProgress}>
      <View style={{height: '100%', width: `${progress * 100}%`, backgroundColor: accent}} />
    </View>
  );
}

function TimerLabel({until}: {until: number}) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.max(0, Math.ceil((until - now) / 1000));
  return (
    <Text style={styles.dockLabel}>
      {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
    </Text>
  );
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
  origin,
  canSwitch,
  provenance,
  onProvenance,
  matchedSource,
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
  const {swatches, onArtworkLoad} = useArtworkColor(playback.url);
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
    coverScale.set(reduced ? 1 : withSpring(target, motion.POP));
    return () => cancelAnimation(coverScale);
  }, [playing, reduced, coverScale]);
  const coverOffset = useSharedValue(0);
  const changeSong = actions.changeSong;
  const swipe = usePanGesture({
    enabled: !miniCover,
    activeOffsetX: [-12, 12],
    failOffsetY: [-10, 10],
    onActivate: () => cancelAnimation(coverOffset),
    onUpdate: ({translationX}) => {
      if (!reduced) coverOffset.set(translationX * 0.65);
    },
    onDeactivate: ({canceled, translationX, velocityX}) => {
      const distance = translationX + velocityX * 0.13;
      if (!canceled && Math.abs(distance) > coverSize * 0.26)
        scheduleOnRN(changeSong, distance < 0 ? 'next' : 'pre');
      coverOffset.set(reduced ? 0 : withSpring(0, motion.SNAP));
    },
  });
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
        {
          translateX:
            startX * (1 - open) + open * compact * thumbnailX + coverOffset.get() * (1 - compact),
        },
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
      <View
        collapsable={false}
        pointerEvents={queueOpen || !playback.showLyric ? 'none' : 'auto'}
        importantForAccessibility={queueOpen ? 'no-hide-descendants' : 'auto'}
        style={[StyleSheet.absoluteFill, queueOpen && {opacity: 0}]}
      >
        {playback.showLyric && (
          <LyricsView
            animatedOpacity={lyricProgress}
            lyric={lyric}
            hasTrans={hasTrans}
            playState={queueOpen || playback.isBackground ? 'paused' : playback.playState}
            position={position}
            onTap={actions.toggleLyric}
            shareLyric={
              queue.tracks[queue.playingIndex].mainTrackId ? undefined : actions.shareLyric
            }
            seekTo={actions.seek}
            highContrast={highContrast}
            reducedMotion={reduced}
            showTrans={playback.showTrans}
            changeShowTrans={actions.toggleTranslation}
            changeFontSize={actions.changeFontSize}
            lyricFontSize={playback.lyricFontSize}
            getLyricIndex={actions.getLyricIndex}
            notice={playback.lyricNotice}
            loadLyrics={actions.loadLyrics}
            matchedSource={matchedSource}
          />
        )}
      </View>
      {queueOpen && (
        <View collapsable={false} style={StyleSheet.absoluteFill}>
          {queueView}
        </View>
      )}
      {!miniCover &&
        drag(
          <View collapsable={false} style={styles.coverTouch}>
            <GestureDetector gesture={swipe}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="显示歌词"
                onPress={actions.toggleLyric}
                onLongPress={actions.detail}
                style={{width: coverSize, height: coverSize}}
              />
            </GestureDetector>
          </View>,
        )}
    </View>
  );
  return (
    <View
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
      <AmbientArtwork colors={swatches} highContrast={highContrast} />
      {drag(
        <Animated.View collapsable={false} style={[styles.topBar, transportStyle]}>
          <Pressable
            ref={handle}
            accessibilityRole="button"
            accessibilityLabel="收起播放器"
            onPress={actions.close}
            style={styles.handle}
          >
            <Icon name="chevron-down" color="#fff" size={32} />
          </Pressable>
          <Text numberOfLines={1} style={styles.origin}>
            {queueOpen ? '播放队列' : playback.showLyric ? '歌词' : origin}
          </Text>
          <ControlIcon
            accessibilityLabel="更多播放操作"
            name="dots-horizontal"
            color="#fff"
            size={28}
            onPress={actions.detail}
          />
        </Animated.View>,
      )}
      <View style={[styles.body, landscape && styles.columns]}>
        <View style={styles.body}>
          {miniCover && drag(metadata)}
          {stageContent}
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
              <View style={styles.errorBar}>
                <Text accessibilityLiveRegion="polite" style={styles.error} numberOfLines={2}>
                  {playback.playbackError}
                </Text>
                {(playback.missingBackendFor || canSwitch) && (
                  <Pressable
                    accessibilityRole="button"
                    onPress={
                      playback.missingBackendFor ? actions.manageBackends : actions.switchSource
                    }
                    style={[styles.errorButton, styles.primaryError]}
                  >
                    <Text style={{color: '#141312', fontWeight: '700'}}>
                      {playback.missingBackendFor ? '管理后端' : '其他来源'}
                    </Text>
                  </Pressable>
                )}
              </View>
            )}
            <View style={styles.transport}>
              <PlaybackControls
                entryId={entryId}
                duration={playback.duration}
                position={position}
                slidingStart={() => actions.slidingStart(entryId)}
                slidingEnd={(value) => actions.slidingEnd(value, entryId)}
                slidingPreview={(value) => actions.slidingPreview(value, entryId)}
                slidingCancel={() => actions.slidingCancel(entryId)}
                playState={playback.playState}
                changeSong={actions.changeSong}
                togglePlay={actions.togglePlay}
                loadState={playback.loadState}
                shuffle={playback.shuffle}
                repeat={playback.repeat}
                toggleShuffle={actions.toggleShuffle}
                cycleRepeat={actions.cycleRepeat}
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
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={'来源与音质，' + provenance}
                style={styles.provenance}
                onPress={onProvenance}
              >
                <View
                  style={[
                    styles.provenanceDot,
                    {
                      backgroundColor:
                        sourceDotColor[
                          queue.tracks[queue.playingIndex]?.sourceRef?.sourceId ?? ''
                        ] ?? '#ffffff99',
                    },
                  ]}
                />
                <Text numberOfLines={1} style={styles.provenanceLabel}>
                  {provenance}
                </Text>
                <Icon name="chevron-down" size={16} color="#fff" />
              </Pressable>
              {(!!playback.sleepUntil || playback.sleepAtEnd) && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="睡眠定时"
                  style={styles.action}
                  onPress={actions.openTimer}
                >
                  <Icon name="timer-outline" color="#fff" size={21} />
                  {playback.sleepUntil ? (
                    <TimerLabel until={playback.sleepUntil} />
                  ) : (
                    <Text style={styles.dockLabel}>本曲结束</Text>
                  )}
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
                  <Icon name="playlist-music" color="#fff" size={29} />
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
            borderRadius: 16,
            backgroundColor: '#201a20',
            elevation: miniCover ? 0 : 10,
          },
          artworkStyle,
        ]}
      >
        <Artwork
          uri={playback.url}
          fadeDuration={0}
          onLoad={onArtworkLoad}
          iconSize={56}
          style={{width: coverSize, height: coverSize, borderRadius: 16}}
        />
      </Animated.View>
    </View>
  );
}
const sourceDotColor: Record<string, string> = {
  'org.openrewind.netease': '#f06d75',
  'org.openrewind.qqmusic': '#47c58a',
  'org.openrewind.local': '#d4a862',
};
const HANDLE_HEIGHT = 56;
const styles = StyleSheet.create({
  container: {flex: 1},
  body: {flex: 1, minWidth: 0, minHeight: 0},
  columns: {flexDirection: 'row'},
  landscapeTransport: {flex: 1, minWidth: 0, justifyContent: 'center'},
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    height: HANDLE_HEIGHT,
    paddingHorizontal: 14,
  },
  origin: {color: '#fff', fontWeight: '600', fontSize: 15, textAlign: 'center', flex: 1},
  handle: {width: 48, height: 48, alignItems: 'center', justifyContent: 'center'},
  provenance: {
    alignSelf: 'center',
    paddingHorizontal: 12,
    minHeight: 48,
    borderRadius: 999,
    backgroundColor: '#ffffff16',
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
    flexShrink: 1,
    marginBottom: 4,
  },
  provenanceDot: {width: 7, height: 7, borderRadius: 4},
  provenanceLabel: {color: '#fff', fontSize: 13, fontWeight: '600', flexShrink: 1},
  mini: {flex: 1, borderRadius: 16, overflow: 'hidden'},
  miniProgress: {
    position: 'absolute',
    left: 8,
    right: 8,
    bottom: 0,
    height: 2,
    backgroundColor: '#8882',
  },
  coverTouch: {...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center'},
  stage: {flex: 1, minHeight: 0, justifyContent: 'center', alignItems: 'center'},
  track: {flexDirection: 'row', alignItems: 'center', paddingHorizontal: 24, paddingVertical: 8},
  smallTrack: {paddingVertical: 4},
  thumbnail: {width: 54, height: 54, borderRadius: 6, marginRight: 10},
  trackText: {flex: 1, gap: 2},
  title: {fontSize: 25, fontWeight: '700', color: '#fff'},
  compactTitle: {fontSize: 17},
  artist: {color: '#e8e5e9', fontSize: 16},
  artistLink: {minHeight: 48, flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start'},
  artistName: {flexShrink: 1},
  artistPressed: {opacity: 0.7},
  errorBar: {
    marginHorizontal: 24,
    paddingLeft: 12,
    paddingRight: 6,
    paddingVertical: 3,
    borderRadius: 14,
    backgroundColor: '#0004',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  error: {color: '#fff', flex: 1, fontSize: 13},
  errorButton: {justifyContent: 'center', minHeight: 44, paddingHorizontal: 9, borderRadius: 999},
  primaryError: {backgroundColor: '#fff'},
  transport: {paddingHorizontal: 25},
  secondaryActions: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    justifyContent: 'space-between',
    minHeight: 56,
  },
  action: {height: 48, width: 58, justifyContent: 'center', alignItems: 'center'},
  dockLabel: {color: '#ffffffb5', fontSize: 11, fontVariant: ['tabular-nums'], marginTop: 2},
  selected: {backgroundColor: 'rgba(255,255,255,0.24)', borderRadius: 8, padding: 3},
});

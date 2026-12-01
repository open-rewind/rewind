// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import React, {useContext, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {
  Animated,
  AccessibilityInfo,
  Pressable,
  StatusBar,
  StyleSheet,
  View,
  useAnimatedValue,
  useColorScheme,
  useWindowDimensions,
  type GestureResponderHandlers,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import {Menu, MenuOption, MenuOptions, MenuTrigger} from 'react-native-popup-menu';
import {Icon} from '../../shared/rewind-ui/components';
import Artwork from '../../shared/rewind-ui/components/Artwork';
import Text from '../../shared/rewind-ui/components/Text';
import {extractFullInfo} from '../../shared/catalog-ui/services/trackInfo';
import {
  artworkSurface,
  contrastRatio,
  displayColors,
} from '../../shared/rewind-ui/theme/artworkColors';
import {useArtworkColor} from '../../shared/rewind-ui/theme/useArtworkColor';
import {motion, ReducedMotionContext} from '../../shared/rewind-ui/theme/motion';
import parseArtist from '../../shared/rewind-ui/utils/parseArtist';
import type {PlayerProps, PlayerState, QueueSnapshot} from '../../shared/rewind-ui/player/types';
import ControlIcon from './ControlIcon';
import LyricsView from './LyricsView';
import MiniPlayer from './MiniPlayer';
import PlaybackControls from './PlaybackControls';
import type Player from './index';
import buttons from './buttons';

interface Props {
  highContrast: boolean;
  expanded: boolean;
  keyboardVisible: boolean;
  playback: PlayerState;
  queue: Pick<QueueSnapshot, 'tracks' | 'songItemInfo'> & {playingIndex: number};
  actions: Player['actions'];
  capabilities: {social: boolean; record: boolean; radio: boolean; like: boolean};
  queueOpen: boolean;
  queueView: React.ReactNode;
  progress: Animated.Value;
  drag: GestureResponderHandlers;
  lyricProgress: Animated.Value;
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
      playMode={playback.playMode}
      randomArray={playback.randomArray}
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
  queue,
  actions,
  capabilities,
  progress,
  drag,
  queueOpen,
  queueView,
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
  const menuColors = displayColors(useColorScheme() === 'light');
  const menuForeground = useColorScheme() === 'light' ? '#161616' : '#fff';
  const reduced = useContext(ReducedMotionContext);
  const [stage, setStage] = useState({width, height: Math.max(1, height - 330)});
  const miniCover = queueOpen || playback.showLyric;
  const thumbnail = useAnimatedValue(miniCover ? 1 : 0);
  const [thumbnailY, setThumbnailY] = useState(31);
  useLayoutEffect(() => {
    const toValue = Number(miniCover);
    if (reduced) {
      thumbnail.setValue(toValue);
      return;
    }
    const animation = Animated.timing(thumbnail, {
      toValue,
      duration: motion.panel,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [thumbnail, miniCover, reduced]);
  const coverSize = Math.max(1, Math.min(stage.width * 0.87, stage.height, 484));
  const playing = playback.playState === 'playing';
  const coverScale = useAnimatedValue(playing ? 1 : 0.75 / 0.87);
  useLayoutEffect(() => {
    const toValue = playing ? 1 : 0.75 / 0.87;
    if (reduced) {
      coverScale.setValue(toValue);
      return;
    }
    const change = Animated.timing(coverScale, {
      toValue,
      duration: motion.panel,
      useNativeDriver: true,
    });
    change.start();
    return () => change.stop();
  }, [playing, reduced, coverScale]);
  const centerX = insets.left + stage.width / 2;
  const centerY = insets.top + HANDLE_HEIGHT + stage.height / 2;
  const startX = 43 - centerX;
  const startY = 32 - centerY;
  const artworkTransform = useMemo(() => {
    const thumbnailProgress = Animated.multiply(progress, thumbnail);
    const fullScale = Animated.add(
      coverScale,
      Animated.multiply(thumbnail, Animated.subtract(54 / coverSize, coverScale)),
    );
    return [
      {
        translateX: Animated.add(
          progress.interpolate({inputRange: [0, 1], outputRange: [startX, 0]}),
          Animated.multiply(thumbnailProgress, insets.left + 51 - centerX),
        ),
      },
      {
        translateY: Animated.add(
          progress.interpolate({inputRange: [0, 1], outputRange: [startY, 0]}),
          Animated.multiply(thumbnailProgress, insets.top + HANDLE_HEIGHT + thumbnailY - centerY),
        ),
      },
      {
        scale: Animated.add(
          42 / coverSize,
          Animated.multiply(progress, Animated.subtract(fullScale, 42 / coverSize)),
        ),
      },
    ];
  }, [
    thumbnail,
    progress,
    coverScale,
    coverSize,
    startX,
    startY,
    centerX,
    centerY,
    thumbnailY,
    insets.top,
    insets.left,
  ]);
  const {song, singer} = queue.songItemInfo;
  const contentOpacity = useMemo(
    () => progress.interpolate({inputRange: [0, 0.35, 1], outputRange: [0, 0, 1]}),
    [progress],
  );
  const menu = (
    <Menu>
      <MenuTrigger
        accessibilityLabel="更多播放操作"
        accessibilityRole="button"
        customStyles={{triggerWrapper: styles.menuButton}}
      >
        <Icon name={buttons.MORE.name} color="#fff" size={26} />
      </MenuTrigger>
      <MenuOptions
        customStyles={{
          optionsContainer: {backgroundColor: menuColors.bar, borderRadius: 12},
          optionWrapper: {minHeight: 48, justifyContent: 'center', paddingHorizontal: 16},
          optionText: {color: menuForeground, fontSize: 16},
        }}
      >
        <MenuOption onSelect={actions.detail} text="歌曲详情和操作" />
        {capabilities.social && <MenuOption onSelect={actions.comment} text="评论" />}
        <MenuOption onSelect={actions.timer} text="睡眠定时" />
        {capabilities.radio && (
          <MenuOption
            onSelect={actions.toggleFM}
            text={playback.isFM ? '退出私人 FM' : '私人 FM'}
          />
        )}
        {capabilities.record && <MenuOption onSelect={actions.recordPlay} text="记录播放次数" />}
      </MenuOptions>
    </Menu>
  );
  const metadata = (
    <View style={[styles.track, miniCover && styles.smallTrack]} {...(miniCover ? drag : {})}>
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
        <Text numberOfLines={1} style={styles.artist}>
          {parseArtist(singer)}
        </Text>
      </View>
      {capabilities.like && (
        <ControlIcon
          name={playback.isLike ? buttons.HEART.name : buttons.HEART_OFF.name}
          color="#fff"
          accessibilityLabel={playback.isLike ? '取消喜爱' : '喜爱'}
          busy={playback.likePending}
          onPress={actions.like}
          size={23}
        />
      )}
      {menu}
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
      <StatusBar barStyle="light-content" />
      <View {...drag} collapsable={false}>
        <Pressable
          ref={handle}
          accessibilityRole="button"
          accessibilityLabel="收起播放器"
          onPress={actions.close}
          style={styles.handle}
        >
          <View style={styles.grip} />
        </Pressable>
      </View>
      <View style={[styles.body, landscape && styles.columns]}>
        <View style={styles.body}>
          {miniCover && metadata}
          <View
            style={styles.stage}
            {...(!miniCover ? drag : {})}
            onLayout={({nativeEvent: {layout}}) => {
              if (!miniCover) setStage({width: layout.width, height: layout.height});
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
                currentTime={playback.currentTime}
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
        </View>
        {!hideTransport && (
          <Animated.View
            style={[
              {opacity: contentOpacity, paddingBottom: height < 580 ? 0 : 8},
              landscape && styles.landscapeTransport,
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
                duration={playback.duration}
                currentTime={playback.currentTime}
                slidingStart={actions.slidingStart}
                onSliderValueChange={actions.slide}
                slidingEnd={actions.slidingEnd}
                playState={playback.playState}
                changeSong={actions.changeSong}
                togglePlay={actions.togglePlay}
                loadState={playback.loadState}
              />
            </View>
            <View style={styles.secondaryActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="歌词"
                accessibilityState={{selected: playback.showLyric && !queueOpen}}
                onPress={actions.toggleLyric}
                style={styles.action}
              >
                <View style={playback.showLyric && !queueOpen && styles.selected}>
                  <Icon name="comment-text" color="#fff" size={24} />
                </View>
              </Pressable>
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
        style={{
          position: 'absolute',
          left: centerX - coverSize / 2,
          top: centerY - coverSize / 2,
          transform: artworkTransform,
        }}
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
  menuButton: {minHeight: 48, minWidth: 48, justifyContent: 'center', alignItems: 'center'},
  error: {color: '#fff', marginHorizontal: 28, fontSize: 14},
  transport: {paddingHorizontal: 25},
  secondaryActions: {flexDirection: 'row', justifyContent: 'space-evenly', minHeight: 48},
  action: {height: 48, width: 58, justifyContent: 'center', alignItems: 'center'},
  selected: {backgroundColor: 'rgba(255,255,255,0.24)', borderRadius: 8, padding: 3},
});

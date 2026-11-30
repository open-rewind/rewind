// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import React, {useContext, useLayoutEffect, useMemo, useState} from 'react';
import {
  Animated,
  Easing,
  PanResponder,
  Pressable,
  StyleSheet,
  View,
  useAnimatedValue,
  useColorScheme,
  type PanResponderInstance,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import {Menu, MenuOption, MenuOptions, MenuTrigger} from 'react-native-popup-menu';
import {Icon} from '../../shared/rewind-ui/components';
import Artwork from '../../shared/rewind-ui/components/Artwork';
import {extractFullInfo} from '../../shared/catalog-ui/services/trackInfo';
import Text from '../../shared/rewind-ui/components/Text';
import {savePicture} from '../../shared/rewind-ui/modals/commands';
import {palette} from '../../shared/rewind-ui/theme/constants';
import {artworkSurface} from '../../shared/rewind-ui/theme/artworkColors';
import {useArtworkColor} from '../../shared/rewind-ui/theme/useArtworkColor';
import {motion, ReducedMotionContext} from '../../shared/rewind-ui/theme/motion';
import parseArtist from '../../shared/rewind-ui/utils/parseArtist';
import timeFormatter from '../../shared/rewind-ui/utils/timeFormatter';
import type {PlayerProps, PlayerState, QueueSnapshot} from '../../shared/rewind-ui/player/types';
import buttons from './buttons';
import AnimatedPlayButton from './AnimatedPlayButton';
import ControlIcon from './ControlIcon';
import LyricsView from './LyricsView';
import MiniPlayer from './MiniPlayer';
import PlaybackControls from './PlaybackControls';
import PlayButton from './PlayButton';
import SeekBar from './SeekBar';
import type Player from './index';

export interface PlayerViewProps {
  sourceName?: string;
  capabilities: {social: boolean; record: boolean; radio: boolean};
  playback: PlayerState;
  queue: Pick<QueueSnapshot, 'tracks' | 'songItemInfo'> & {playingIndex: number};
  settings: PlayerProps['settings'];
  actions: Player['actions'];
  gesture: {slider?: PanResponderInstance; volume?: PanResponderInstance; sliding: boolean};
  lyricProgress: Animated.Value;
  lyric: PlayerProps['lyric'];
  hasTrans: boolean;
}

export function MiniPlayerView({
  playback,
  queue,
  settings,
  actions,
}: Pick<PlayerViewProps, 'playback' | 'queue' | 'settings' | 'actions'>) {
  const uri = extractFullInfo(queue.tracks[queue.playingIndex]).img;
  const {swatch, onArtworkLoad} = useArtworkColor(uri);
  const light = useColorScheme() === 'light';
  return (
    <MiniPlayer
      playingIndex={queue.playingIndex}
      tracks={queue.tracks}
      changeSong={actions.changeSong}
      playerOpen={actions.open}
      playMode={playback.playMode}
      randomArray={playback.randomArray}
      playState={playback.playState}
      togglePlay={actions.togglePlay}
      loadState={playback.loadState}
      currentTime={playback.currentTime}
      duration={playback.duration}
      onNowPlaying={actions.showQueue}
      onArtworkLoad={onArtworkLoad}
      tint={swatch ? artworkSurface(light, swatch, 'bar') : undefined}
      hideTopBorder={settings.hideMiniPlayerTopBorder}
      playbackError={playback.playbackError}
      unknown={playback.isFM}
      currentMiniLyric={
        playback.queueFeedback ||
        (!settings.hideMiniLyric && playback.playState === 'playing' && playback.currentMiniLyric)
      }
    />
  );
}

export default function PlayerView({
  sourceName,
  capabilities,
  playback,
  queue,
  settings,
  actions,
  gesture,
  lyricProgress,
  lyric,
  hasTrans,
}: PlayerViewProps) {
  const [artworkSize, setArtworkSize] = useState(0);
  const artworkGesture = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, {dy, dx}) =>
          Math.abs(dy) > 18 && Math.abs(dy) > Math.abs(dx),
        onPanResponderRelease: (_, {dy}) => {
          if (dy > 48) actions.close();
          else if (dy < -48) actions.toggleTools();
        },
      }),
    [actions],
  );
  const {
    url,
    showLyric,
    showTool,
    showSlider,
    showTrans,
    showCoverElevation,
    playState,
    loadState,
    currentTime,
    duration,
    playMode,
    isLike,
    likePending,
    lyricFontSize,
    lrcText,
    playbackError,
  } = playback;
  const light = useColorScheme() === 'light';
  const {swatch, onArtworkLoad} = useArtworkColor(url);
  const reduceMotion = useContext(ReducedMotionContext);
  const modeProgress = useAnimatedValue(showTool ? 1 : 0);
  const [fullHeight, setFullHeight] = useState(0);
  const [compactHeight, setCompactHeight] = useState(0);
  const controlsMeasured = fullHeight > 0 && compactHeight > 0;
  const controlHeight = useMemo(
    () =>
      modeProgress.interpolate({
        inputRange: [0, 1],
        outputRange: [compactHeight, fullHeight],
      }),
    [modeProgress, compactHeight, fullHeight],
  );
  const compactOpacity = useMemo(() => Animated.subtract(1, modeProgress), [modeProgress]);
  useLayoutEffect(() => {
    const toValue = showTool ? 1 : 0;
    if (reduceMotion) {
      modeProgress.setValue(toValue);
      return;
    }
    const transition = Animated.timing(modeProgress, {
      toValue,
      duration: motion.panel,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
      isInteraction: false,
    });
    transition.start();
    return () => transition.stop();
  }, [modeProgress, reduceMotion, showTool]);
  const {song, singer} = queue.songItemInfo;
  const coverRadius = !showTool && settings.isRound ? artworkSize / 2 : 12;
  const leftResponder = settings.reverseGestureHands ? gesture.volume : gesture.slider;
  const rightResponder = settings.reverseGestureHands ? gesture.slider : gesture.volume;
  const compactSlider =
    showSlider && (!settings.isRound || !settings.hideRoundSlider || gesture.sliding);
  const compactLyricIndex =
    !showLyric && !settings.hideFloatLyric && lyric
      ? actions.getLyricIndex(lyric, currentTime)
      : null;
  const compactLyric = compactLyricIndex === null ? undefined : lyric?.[compactLyricIndex];
  const seekProps = {
    duration,
    currentTime,
    slidingStart: actions.slidingStart,
    onSliderValueChange: actions.slide,
    slidingEnd: actions.slidingEnd,
  };
  return (
    <View style={styles.container}>
      <LinearGradient
        pointerEvents="none"
        colors={[artworkSurface(light, swatch), artworkSurface(light, undefined)]}
        style={StyleSheet.absoluteFill}
      />
      <View style={styles.header}>
        <ControlIcon
          accessibilityLabel="收起播放器"
          name="chevron-down"
          onPress={actions.close}
          color={palette.text}
        />
        <Text numberOfLines={1} style={styles.source}>
          {sourceName ?? '正在播放'}
        </Text>
        <Menu>
          <MenuTrigger
            accessibilityLabel="更多播放操作"
            accessibilityRole="button"
            customStyles={menuTriggerStyles}
          >
            <Icon name={buttons.MORE.name} color={palette.text} size={24} />
          </MenuTrigger>
          <MenuOptions customStyles={menuOptionsStyles}>
            <MenuOption onSelect={actions.detail} text="歌曲详情和操作" />
            <MenuOption
              onSelect={actions.toggleTools}
              text={showTool ? '精简模式' : '显示完整控件'}
            />
            <MenuOption onSelect={actions.timer} text="睡眠定时" />
            {capabilities.radio && (
              <MenuOption
                onSelect={actions.toggleFM}
                text={playback.isFM ? '退出私人 FM' : '私人 FM'}
              />
            )}
            {capabilities.record && (
              <MenuOption onSelect={actions.recordPlay} text="记录播放次数" />
            )}
          </MenuOptions>
        </Menu>
      </View>

      <View
        style={[styles.stage, !showLyric && styles.coverStage]}
        onLayout={({nativeEvent: {layout}}) =>
          setArtworkSize(Math.max(0, Math.min(layout.width - 56, layout.height - 24, 440)))
        }
      >
        {showLyric ? (
          <LyricsView
            showTool={showTool}
            animatedOpacity={lyricProgress}
            lyric={lyric}
            hasTrans={hasTrans}
            playState={playState}
            currentTime={currentTime}
            onTap={actions.toggleLyric}
            seekTo={actions.seek}
            lrcText={lrcText}
            showTrans={showTrans}
            changeShowTrans={actions.toggleTranslation}
            changeFontSize={actions.changeFontSize}
            lyricFontSize={lyricFontSize}
            getLyricIndex={actions.getLyricIndex}
          />
        ) : (
          <>
            <View {...artworkGesture.panHandlers}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="显示歌词"
                onPress={actions.toggleLyric}
                onLongPress={
                  url ? () => savePicture({img: url, song: song ?? undefined}) : undefined
                }
                style={[
                  styles.artworkFrame,
                  {borderRadius: coverRadius},
                  showCoverElevation && styles.artworkShadow,
                ]}
              >
                <Artwork
                  uri={url}
                  onLoad={onArtworkLoad}
                  iconSize={Math.min(64, artworkSize / 4)}
                  style={{
                    width: artworkSize,
                    height: artworkSize,
                    borderRadius: coverRadius,
                  }}
                />
              </Pressable>
            </View>
            {!showTool && leftResponder && (
              <View style={[styles.edge, styles.left]} {...leftResponder.panHandlers} />
            )}
            {!showTool && rightResponder && (
              <View style={[styles.edge, styles.right]} {...rightResponder.panHandlers} />
            )}
          </>
        )}
      </View>

      <View style={styles.footer}>
        <View style={styles.track}>
          <View style={styles.trackText}>
            <Text accessibilityRole="header" numberOfLines={2} style={styles.title}>
              {song}
            </Text>
            <Text numberOfLines={1} style={styles.artist}>
              {parseArtist(singer)}
            </Text>
          </View>
          {capabilities.social && (
            <ControlIcon
              accessibilityLabel={isLike ? '取消喜欢' : '喜欢'}
              name={isLike ? buttons.HEART.name : buttons.HEART_OFF.name}
              onPress={actions.like}
              busy={likePending}
              color={isLike ? palette.accent : palette.text}
              size={24}
            />
          )}
        </View>
        {!!playbackError && (
          <Text accessibilityLiveRegion="polite" numberOfLines={2} style={styles.error}>
            {playbackError}
          </Text>
        )}
        <Animated.View style={[styles.controlsFrame, controlsMeasured && {height: controlHeight}]}>
          <Animated.View
            pointerEvents={showTool ? 'auto' : 'none'}
            importantForAccessibility={showTool ? 'auto' : 'no-hide-descendants'}
            onLayout={({nativeEvent: {layout}}) => setFullHeight(layout.height)}
            style={[
              styles.controlsLayer,
              !controlsMeasured && showTool && styles.controlsInFlow,
              {opacity: modeProgress},
            ]}
          >
            <PlaybackControls
              {...seekProps}
              playState={playState}
              changeSong={actions.changeSong}
              togglePlay={actions.togglePlay}
              loadState={loadState}
            />
          </Animated.View>
          <Animated.View
            pointerEvents={showTool ? 'none' : 'auto'}
            importantForAccessibility={showTool ? 'no-hide-descendants' : 'auto'}
            onLayout={({nativeEvent: {layout}}) => setCompactHeight(layout.height)}
            style={[
              styles.controlsLayer,
              !controlsMeasured && !showTool && styles.controlsInFlow,
              {opacity: compactOpacity},
            ]}
          >
            {!!compactLyric && (
              <Text numberOfLines={2} style={styles.artist}>
                {showTrans ? compactLyric.trans?.txt || compactLyric.txt : compactLyric.txt}
              </Text>
            )}
            {compactSlider && <SeekBar {...seekProps} loaded={loadState === 'ready'} />}
            {(!settings.hidePlayingTime || gesture.sliding) && (
              <Text style={styles.artist}>
                {timeFormatter.parseTime(currentTime)} / {timeFormatter.parseTime(duration)}
              </Text>
            )}
            <View style={styles.compactControls}>
              <PlayButton
                playState={playState}
                loadState={loadState}
                onPress={actions.togglePlay}
                size={28}
              />
            </View>
          </Animated.View>
        </Animated.View>
        <View style={styles.secondaryActions}>
          {showTool && (
            <AnimatedPlayButton
              playMode={playMode}
              onPress={actions.changePlayMode}
              color={palette.accent}
              size={22}
            />
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityState={{selected: showLyric}}
            onPress={actions.toggleLyric}
            style={[styles.secondaryButton, showLyric && styles.selected]}
          >
            <Icon name={showLyric ? 'image' : buttons.NOTE.name} color={palette.accent} size={18} />
            <Text style={styles.actionText}>{showLyric ? '封面' : '歌词'}</Text>
          </Pressable>
          {capabilities.social && (
            <Pressable
              accessibilityRole="button"
              onPress={actions.comment}
              style={styles.secondaryButton}
            >
              <Icon name="chat-outline" color={palette.accent} size={18} />
              <Text style={styles.actionText}>评论</Text>
            </Pressable>
          )}
          <ControlIcon
            name={buttons.LIST.name}
            accessibilityLabel="播放队列"
            onPress={actions.showQueue}
            color={palette.accent}
            size={22}
          />
          {!settings.hideBottomTip && (
            <Text style={styles.position}>
              {queue.playingIndex + 1} / {queue.tracks.length}
            </Text>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: palette.background, overflow: 'hidden'},
  header: {minHeight: 52, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12},
  source: {
    flex: 1,
    textAlign: 'center',
    color: palette.secondaryText,
    fontSize: 14,
    fontWeight: '600',
  },
  stage: {flex: 1, minHeight: 0, alignItems: 'center', justifyContent: 'center'},
  coverStage: {paddingTop: 24},
  artworkFrame: {backgroundColor: palette.elevated},
  artworkShadow: {elevation: 8, shadowColor: '#000'},
  edge: {width: '15%', position: 'absolute', top: 0, bottom: 0},
  left: {left: 0},
  right: {right: 0},
  footer: {paddingHorizontal: 28, paddingBottom: 10},
  track: {minHeight: 54, flexDirection: 'row', alignItems: 'center', marginTop: 4, marginBottom: 6},
  trackText: {flex: 1, gap: 3},
  title: {color: palette.text, fontSize: 28, fontWeight: '700'},
  artist: {color: palette.secondaryText, fontSize: 15},
  error: {color: palette.danger, fontSize: 13, marginBottom: 2},
  controlsFrame: {overflow: 'hidden'},
  controlsLayer: {position: 'absolute', top: 0, left: 0, right: 0},
  controlsInFlow: {position: 'relative'},
  compactControls: {flexDirection: 'row', justifyContent: 'center', gap: 20},
  secondaryActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  secondaryButton: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  selected: {backgroundColor: palette.elevated},
  actionText: {fontSize: 13, color: palette.text},
  position: {fontSize: 12, color: palette.secondaryText},
  menuTrigger: {minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center'},
  menu: {backgroundColor: palette.elevated, borderRadius: 12},
  menuOption: {minHeight: 48, justifyContent: 'center', paddingHorizontal: 16},
  menuText: {color: palette.text, fontSize: 15},
});
const menuTriggerStyles = {triggerWrapper: styles.menuTrigger};
const menuOptionsStyles = {
  optionsContainer: styles.menu,
  optionWrapper: styles.menuOption,
  optionText: styles.menuText,
};

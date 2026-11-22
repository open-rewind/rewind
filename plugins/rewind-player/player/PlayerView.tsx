import React from 'react';
import {Animated, View} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import * as Animatable from 'react-native-animatable';
import {Background, TouchableBorderless} from '../../shared/rewind-ui/components';
import PlayButton from './PlayButton';
import Text from '../../shared/rewind-ui/components/Text';
import {DEVICE_WIDTH, STATUS_BAR_HEIGHT} from '../../shared/rewind-ui/theme/constants';
import buttons from './buttons';
import styles from './styles';
import parseArtist from '../../shared/rewind-ui/utils/parseArtist';
import timeFormatter from '../../shared/rewind-ui/utils/timeFormatter';
import dimensions from '../../shared/rewind-ui/native/dimensions';
import PlaybackTime from './PlaybackTime';
import Cover from './Cover';
import TrackTitle from './TrackTitle';
import ControlIcon from './ControlIcon';
import Toolbar from './Toolbar';
import LyricsView from './LyricsView';
import MiniPlayer from './MiniPlayer';
import PlaybackControls from './PlaybackControls';
import QueuePosition from './QueuePosition';
import SeekBar from './SeekBar';
import LyricTime from './LyricTime';
import ExtraPlaybackControls from './ExtraPlaybackControls';
import type {PlayerState, QueueSnapshot, PlayerProps} from '../../shared/rewind-ui/player/types';
import type {PanResponderInstance} from 'react-native';
import type Player from './index';
export interface PlayerViewProps {
  capabilities: {social: boolean; record: boolean; radio: boolean};
  playback: PlayerState;
  queue: Pick<QueueSnapshot, 'tracks' | 'songItemInfo'> & {playingIndex: number};
  settings: PlayerProps['settings'];
  actions: Player['actions'];
  gesture: {
    slider?: PanResponderInstance;
    volume?: PanResponderInstance;
    y0: number | null;
    sliding: boolean;
  };
  animatedOpacity: Animated.Value;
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
      hideTopBorder={settings.hideMiniPlayerTopBorder}
      isRound={settings.isRound}
      unknown={playback.isFM}
      currentMiniLyric={
        !settings.hideMiniLyric && playback.playState === 'playing' && playback.currentMiniLyric
      }
    />
  );
}

export default function PlayerView({
  capabilities,
  playback,
  queue,
  settings,
  actions,
  gesture,
  animatedOpacity,
  lyricProgress,
  lyric,
  hasTrans,
}: PlayerViewProps) {
  const {
    url,
    playState,
    loadState,
    showSlider,
    currentTime,
    duration,
    playMode,
    showLyric,
    color,
    showTool,
    isFM,
    isLike,
    lrcText,
    showTrans,
    lyricFontSize,
    showCoverElevation,
    randomArray,
  } = playback;
  const loaded = loadState === 'ready';
  const {
    isRound,
    hideBottomTip,
    hidePlayingTime,
    hideFloatLyric,
    reverseGestureHands,
    hideRoundSlider,
  } = settings;
  const softMenuHeight = settings.navbarPadding ? dimensions.get('SOFT_MENU_BAR_HEIGHT') : 0;
  const leftResponder = reverseGestureHands ? gesture.volume : gesture.slider;
  const rightResponder = reverseGestureHands ? gesture.slider : gesture.volume;
  const sliderVisible =
    showSlider && !((gesture.y0 == null || !gesture.sliding) && hideRoundSlider && isRound);

  return (
    <>
      <Background
        blur
        coverUrl={url}
        bgStyle={{top: null, bottom: 0}}
        imageStyle={[
          isRound && {borderBottomLeftRadius: 0, borderBottomRightRadius: 0},
          showLyric && {opacity: 0.35, borderBottomLeftRadius: 0, borderBottomRightRadius: 0},
        ]}
      />
      <LinearGradient
        pointerEvents="none"
        colors={['rgba(0,0,0,0.4)', 'rgba(0,0,0,0.55)', 'rgba(0,0,0,0.85)']}
        locations={[0, 0.45, 1]}
        style={{position: 'absolute', top: 0, bottom: 0, left: 0, right: 0}}
      />
      <View
        pointerEvents={showLyric ? 'auto' : 'none'}
        accessibilityElementsHidden={!showLyric}
        importantForAccessibility={showLyric ? 'auto' : 'no-hide-descendants'}
        style={{position: 'absolute', top: 0, bottom: 0, left: 0, right: 0}}
      >
        <LyricsView
          showTool={showTool}
          animatedOpacity={lyricProgress}
          hidePlayingTime={hidePlayingTime}
          lyric={lyric}
          hasTrans={hasTrans}
          playState={playState}
          currentTime={currentTime}
          onTap={actions.toggleLyric}
          playSound={actions.play}
          seekTo={actions.seek}
          lrcText={lrcText}
          showTrans={showTrans}
          changeShowTrans={actions.toggleTranslation}
          changeFontSize={actions.changeFontSize}
          lyricFontSize={lyricFontSize}
          getLyricIndex={actions.getLyricIndex}
        />
      </View>
      <Animated.View
        pointerEvents={showLyric ? 'none' : 'auto'}
        accessibilityElementsHidden={showLyric}
        importantForAccessibility={showLyric ? 'no-hide-descendants' : 'auto'}
        style={[
          styles.lyric,
          !showTool && styles.toolHide,
          {opacity: lyricProgress.interpolate({inputRange: [0, 1], outputRange: [1, 0]})},
        ]}
      >
        <Cover
          reverseGestureHands={reverseGestureHands}
          onPlay={showTool ? null : actions.togglePlay}
          onTap={actions.toggleLyric}
          url={url}
          song={queue.songItemInfo.song}
          data={queue.tracks}
          index={queue.playingIndex}
          randomArray={randomArray}
          onNext={() => actions.changeSong('next')}
          onPrev={() => actions.changeSong('pre')}
          unknown={isFM}
          playMode={playMode}
          playState={playState}
          playerClose={actions.close}
          showToolBtn={actions.toggleTools}
          onDetail={actions.detail}
          onNowPlaying={actions.showQueue}
          isRound={isRound}
          showTool={showTool}
          showElevation={showCoverElevation}
        />
      </Animated.View>
      {showLyric && (
        <TrackTitle
          viewStyle={[
            styles.songTitleCon,
            !showTool && {alignItems: 'center', alignSelf: 'center', top: STATUS_BAR_HEIGHT},
          ]}
          title={queue.songItemInfo.song}
          subtitle={parseArtist(queue.songItemInfo.singer)}
          numberOfLines={1}
          titleStyle={[styles.text, playState === 'paused' && {opacity: 0.7}]}
          authorStyle={{fontSize: 13}}
          onPress={actions.togglePlay}
        />
      )}
      {showTool && (
        <PlaybackControls
          duration={duration}
          currentTime={currentTime}
          slidingStart={actions.slidingStart}
          onSliderValueChange={actions.slide}
          slidingEnd={actions.slidingEnd}
          animatedOpacity={animatedOpacity}
          playMode={playMode}
          playState={playState}
          onChangePlayStatus={actions.changePlayMode}
          showLyric={showLyric}
          changeSong={actions.changeSong}
          togglePlay={actions.togglePlay}
          onNowPlaying={actions.showQueue}
          color="#fff"
          loadState={loadState}
        />
      )}
      {!showTool && !hidePlayingTime && showLyric && (
        <LyricTime
          color={color}
          duration={duration}
          currentTime={currentTime}
          showLyric={showLyric}
        />
      )}
      {!showLyric && !showTool && !hideFloatLyric && lyric && (
        <Toolbar
          currentTime={currentTime}
          getLyricIndex={actions.getLyricIndex}
          lyric={lyric}
          showTrans={showTrans}
          animatedOpacity={animatedOpacity}
          SOFT_MENU_HEIGHT={softMenuHeight}
          width={DEVICE_WIDTH}
          isRound={isRound}
        />
      )}
      {!isRound &&
        !showTool &&
        !hidePlayingTime &&
        !showLyric &&
        (gesture.sliding || (playState === 'paused' && loaded)) && (
          <PlaybackTime
            width={DEVICE_WIDTH}
            animatedOpacity={animatedOpacity}
            color={color}
            duration={duration}
            currentTime={currentTime}
          />
        )}
      {showTool && !showLyric && (
        <ExtraPlaybackControls
          capabilities={capabilities}
          animatedOpacity={animatedOpacity}
          onLike={actions.like}
          onComment={actions.comment}
          onDetail={actions.detail}
          onFmMode={actions.toggleFM}
          onTimer={actions.timer}
          showLyric={showLyric}
          playState={playState}
          color={color}
          isFM={isFM}
          isLike={isLike}
          likePending={playback.likePending}
          onCheck={actions.recordPlay}
        />
      )}
      <View style={[styles.topBtn, {left: 10, right: null}]}>
        <ControlIcon
          accessibilityLabel="收起播放器"
          name={buttons.CLOSE.name}
          onPress={() => actions.close()}
          color="#fff"
          size={23}
        />
      </View>
      <TouchableBorderless
        accessibilityLabel={showLyric ? '显示封面' : '显示歌词'}
        onPress={actions.toggleLyric}
        style={[styles.topBtn, {right: 68, width: 52}]}
      >
        <Text>{showLyric ? '封面' : '歌词'}</Text>
      </TouchableBorderless>
      <TouchableBorderless
        accessibilityLabel={showTool ? '隐藏播放控件' : '显示播放控件'}
        onPress={actions.toggleTools}
        style={[styles.topBtn, {right: 10, left: null}]}
      >
        <Text>{showTool ? '精简' : '控件'}</Text>
      </TouchableBorderless>
      {!showTool && !loaded && (!showLyric || loadState === 'failed') && (
        <View style={styles.blankLyric}>
          <PlayButton
            playState={playState}
            loadState={loadState}
            spinSize={55}
            onPress={actions.togglePlay}
          />
        </View>
      )}
      {!hideBottomTip && !showLyric && (
        <QueuePosition
          extraBottomValue={softMenuHeight}
          animatedOpacity={animatedOpacity}
          currentIndex={queue.playingIndex + 1}
          tracksLength={queue.tracks.length}
        />
      )}
      {!showTool && sliderVisible && (
        <SeekBar
          SOFT_MENU_HEIGHT={softMenuHeight}
          showLyric={showLyric}
          isRound={isRound}
          duration={duration}
          currentTime={currentTime}
          loaded={loaded}
          slidingStart={actions.slidingStart}
          onSliderValueChange={actions.slide}
          slidingEnd={actions.slidingEnd}
          width={DEVICE_WIDTH}
        />
      )}
      {leftResponder && (
        <View
          pointerEvents={showLyric || showTool ? 'none' : 'auto'}
          style={styles.vertical}
          {...leftResponder.panHandlers}
        />
      )}
      {rightResponder && (
        <View
          pointerEvents={showLyric || showTool ? 'none' : 'auto'}
          style={[styles.vertical, {left: null, right: 0}]}
          {...rightResponder.panHandlers}
        />
      )}
      {!!gesture.y0 && gesture.sliding && (
        <Animatable.View
          pointerEvents="none"
          animation="fadeIn"
          style={{
            alignItems: 'center',
            justifyContent: 'center',
            position: 'absolute',
            bottom: 100,
            alignSelf: 'center',
          }}
        >
          <Text style={[styles.text, {fontSize: 16}]}>
            {timeFormatter.parseTime(currentTime)} / {timeFormatter.parseTime(duration)}
          </Text>
        </Animatable.View>
      )}
    </>
  );
}

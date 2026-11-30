import * as React from 'react';
import * as ReactNative from 'react-native';
import {palette} from '../../shared/rewind-ui/theme/constants';
import MiniPlayerContent from './MiniPlayerContent';
import PlayButton from './PlayButton';
import ControlIcon from './ControlIcon';
import buttons from './buttons';
import {motion, ReducedMotionContext} from '../../shared/rewind-ui/theme/motion';
import type {TrackFields} from '../../shared/catalog-ui/services/track';
import type {PlayMode, PlayState, PlayerState} from '../../shared/rewind-ui/player/types';
interface Props {
  playingIndex: number;
  tracks: readonly TrackFields[];
  changeSong(direction: 'pre' | 'next'): void;
  playerOpen(): void;
  playMode: PlayMode;
  playState: PlayState;
  togglePlay(): void;
  loadState: PlayerState['loadState'];
  hideTopBorder: boolean;
  unknown: boolean;
  currentMiniLyric?: string | false;
  playbackError?: string;
  onNowPlaying(): void;
  randomArray: readonly number[];
  currentTime: number;
  duration: number;
  tint?: string;
  onArtworkLoad(uri: string): void;
}
class MiniPlayer extends React.PureComponent<Props> {
  static contextType = ReducedMotionContext;
  context = false;
  progress = new ReactNative.Animated.Value(0);
  updateProgress = (animate: boolean) => {
    const {currentTime, duration} = this.props;
    const value = duration > 0 ? Math.min(1, Math.max(0, currentTime / duration)) : 0;
    this.progress.stopAnimation();
    if (animate && !this.context)
      ReactNative.Animated.timing(this.progress, {
        toValue: value,
        duration: motion.state,
        useNativeDriver: true,
      }).start();
    else this.progress.setValue(value);
  };
  componentDidMount() {
    this.updateProgress(false);
  }
  componentDidUpdate(previous: Props) {
    if (
      previous.currentTime === this.props.currentTime &&
      previous.duration === this.props.duration
    )
      return;
    this.updateProgress(
      previous.tracks[previous.playingIndex] === this.props.tracks[this.props.playingIndex],
    );
  }
  componentWillUnmount() {
    this.progress.stopAnimation();
  }
  render() {
    const props = this.props;
    const {
      playingIndex,
      tracks,
      changeSong,
      playerOpen,
      playMode,
      playState,
      togglePlay,
      loadState,
      hideTopBorder,
      unknown,
      currentMiniLyric,
      playbackError,
      onNowPlaying,
      randomArray,
      tint,
      onArtworkLoad,
    } = props;
    return (
      <ReactNative.View
        style={[
          {
            height: '100%',
            width: '100%',
            alignItems: 'center',
            flexDirection: 'row',
            paddingRight: 5,
            backgroundColor: tint,
          },
          hideTopBorder
            ? {
                elevation: 5,
              }
            : {
                borderTopColor: palette.border,
                borderTopWidth: ReactNative.StyleSheet.hairlineWidth,
              },
        ]}
      >
        <MiniPlayerContent
          index={playingIndex}
          data={tracks}
          next={function () {
            return changeSong('next');
          }}
          prev={function () {
            return changeSong('pre');
          }}
          playerOpen={playerOpen}
          playMode={playMode}
          unknown={unknown}
          currentMiniLyric={currentMiniLyric}
          playbackError={playbackError}
          randomArray={randomArray}
          onArtworkLoad={onArtworkLoad}
        />
        <ReactNative.View
          style={{
            width: 48,
            height: '100%',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <PlayButton
            size={25}
            spinSize={30}
            playState={playState}
            loadState={loadState}
            onPress={togglePlay}
            onLongPress={onNowPlaying}
          />
        </ReactNative.View>
        <ControlIcon
          accessibilityLabel="下一首"
          name={buttons.NEXT.name}
          size={24}
          onPress={() => changeSong('next')}
        />
        <ReactNative.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: 2,
            backgroundColor: palette.border,
          }}
        >
          <ReactNative.Animated.View
            style={{
              height: 2,
              backgroundColor: palette.accent,
              transformOrigin: 'left',
              transform: [{scaleX: this.progress}],
            }}
          />
        </ReactNative.View>
      </ReactNative.View>
    );
  }
}
export default MiniPlayer;

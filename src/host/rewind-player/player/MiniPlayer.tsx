import * as React from 'react';
import * as ReactNative from 'react-native';
import MiniPlayerContent from './MiniPlayerContent';
import PlayButton from './PlayButton';
import ControlIcon from './ControlIcon';
import buttons from './buttons';
import type {TrackFields} from '../../shared/catalog-ui/services/track';
import type {PlayMode, PlayState, PlayerState} from '../../shared/rewind-ui/player/types';
interface Props {
  restoreFocus: boolean;
  playingIndex: number;
  tracks: readonly TrackFields[];
  changeSong(direction: 'pre' | 'next'): void;
  playerOpen(): void;
  playMode: PlayMode;
  playState: PlayState;
  togglePlay(): void;
  loadState: PlayerState['loadState'];
  unknown: boolean;
  currentMiniLyric?: string | false;
  playbackError?: string;
  onNowPlaying(): void;
  randomArray: readonly number[];
  tint?: string;
  onArtworkLoad(uri: string): void;
}
class MiniPlayer extends React.PureComponent<Props> {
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
        style={{
          height: '100%',
          width: '100%',
          alignItems: 'center',
          flexDirection: 'row',
          paddingRight: 5,
          backgroundColor: tint,
        }}
      >
        <MiniPlayerContent
          restoreFocus={props.restoreFocus}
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
      </ReactNative.View>
    );
  }
}
export default MiniPlayer;

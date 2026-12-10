import * as React from 'react';
import * as ReactNative from 'react-native';
import MiniPlayerContent from './MiniPlayerContent';
import PlayButton from './PlayButton';
import ControlIcon from './ControlIcon';
import buttons from './buttons';
import type {TrackFields} from '../../shared/catalog-ui/services/track';
import type {PlayState, PlayerState} from '../../shared/rewind-ui/player/types';
import {useDisplayColors} from '../../shared/rewind-ui/theme/useDisplayColors';
interface Props {
  restoreFocus: boolean;
  playingIndex: number;
  tracks: readonly TrackFields[];
  changeSong(direction: 'pre' | 'next'): void;
  playerOpen(): void;
  previousIndex: number;
  nextIndex: number;
  playState: PlayState;
  togglePlay(): void;
  loadState: PlayerState['loadState'];
  unknown: boolean;
  currentMiniLyric?: string | false;
  playbackError?: string;
  onNowPlaying(): void;
  tint?: string;
  onArtworkLoad(uri: string): void;
  onSwitch?: () => void;
}
export default function MiniPlayer(props: Props) {
  const colors = useDisplayColors();
  const {
    playingIndex,
    tracks,
    changeSong,
    playerOpen,
    previousIndex,
    nextIndex,
    playState,
    togglePlay,
    loadState,
    unknown,
    currentMiniLyric,
    playbackError,
    onNowPlaying,
    tint,
    onArtworkLoad,
    onSwitch,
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
        previousIndex={previousIndex}
        nextIndex={nextIndex}
        unknown={unknown}
        currentMiniLyric={currentMiniLyric}
        playbackError={playbackError}
        onArtworkLoad={onArtworkLoad}
      />
      {onSwitch ? (
        <ReactNative.Pressable
          accessibilityRole="button"
          onPress={onSwitch}
          style={{
            minHeight: 44,
            justifyContent: 'center',
            marginRight: 8,
            borderRadius: 999,
            paddingHorizontal: 12,
            backgroundColor: colors.accent,
          }}
        >
          <ReactNative.Text style={{color: colors.onAccent, fontWeight: '700'}}>
            换源播放
          </ReactNative.Text>
        </ReactNative.Pressable>
      ) : (
        <>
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
        </>
      )}
    </ReactNative.View>
  );
}

import * as React from 'react';
import * as ReactNative from 'react-native';
import LyricLine from './LyricLine';
import {Menu, MenuTrigger, MenuOptions, MenuOption} from 'react-native-popup-menu';
import Text from '../../shared/rewind-ui/components/Text';
import Icon from '../../shared/rewind-ui/components/Icon';
import type {LyricLineProps} from './LyricLine';
import type {PlaybackPosition} from './PlayerPresentation';
type PositionedLyrics = Omit<LyricLineProps, 'currentTime'> & {position: PlaybackPosition};
type Props = Omit<PositionedLyrics, 'fontSize' | 'getIndex'> & {
  animatedOpacity: ReactNative.Animated.Value | ReactNative.Animated.AnimatedInterpolation<number>;
  changeFontSize(size: number): void;
  lyricFontSize: number;
  getLyricIndex: LyricLineProps['getIndex'];
};
function PositionedLyricLine({position, ...props}: PositionedLyrics) {
  const currentTime = React.useSyncExternalStore(position.subscribe, position.snapshot);
  return <LyricLine {...props} currentTime={currentTime} />;
}

class LyricsView extends React.PureComponent<Props> {
  render() {
    const props = this.props;
    const {
      highContrast,
      animatedOpacity,
      lyric,
      hasTrans,
      position,
      onTap,
      seekTo,
      showTrans,
      changeShowTrans,
      changeFontSize,
      lyricFontSize,
      getLyricIndex,
      playState,
    } = props;
    return (
      <ReactNative.Animated.View style={{flex: 1, width: '100%', opacity: animatedOpacity}}>
        <ReactNative.View style={{width: '100%', alignItems: 'flex-end', paddingHorizontal: 24}}>
          <Menu>
            <MenuTrigger
              accessibilityLabel="歌词设置"
              accessibilityRole="button"
              customStyles={{
                triggerWrapper: {
                  minWidth: 48,
                  minHeight: 48,
                  alignItems: 'center',
                  justifyContent: 'center',
                },
              }}
            >
              <Icon name="cog-outline" color="#fff" size={20} />
            </MenuTrigger>
            <MenuOptions
              customStyles={{
                optionsContainer: {backgroundColor: '#242424', borderRadius: 12},
                optionWrapper: {minHeight: 48, justifyContent: 'center', paddingHorizontal: 16},
              }}
            >
              {hasTrans && (
                <MenuOption onSelect={changeShowTrans}>
                  <Text style={{color: '#fff'}}>{showTrans ? '隐藏翻译' : '显示翻译'}</Text>
                </MenuOption>
              )}
              <MenuOption
                disabled={lyricFontSize <= 1}
                onSelect={() => changeFontSize(lyricFontSize - 1)}
              >
                <Text style={{color: '#fff'}}>缩小字号</Text>
              </MenuOption>
              <MenuOption
                disabled={lyricFontSize >= 36}
                onSelect={() => changeFontSize(lyricFontSize + 1)}
              >
                <Text style={{color: '#fff'}}>放大字号</Text>
              </MenuOption>
            </MenuOptions>
          </Menu>
        </ReactNative.View>
        <ReactNative.View style={{flex: 1}}>
          <PositionedLyricLine
            playState={playState}
            lyric={lyric}
            hasTrans={hasTrans}
            position={position}
            onTap={onTap}
            seekTo={seekTo}
            highContrast={highContrast}
            reducedMotion={props.reducedMotion}
            showTrans={showTrans}
            changeShowTrans={changeShowTrans}
            changeFontSize={changeFontSize}
            fontSize={lyricFontSize}
            getIndex={getLyricIndex}
          />
        </ReactNative.View>
      </ReactNative.Animated.View>
    );
  }
}
export default LyricsView;

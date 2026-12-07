import * as React from 'react';
import * as ReactNative from 'react-native';
import LyricLine from './LyricLine';
import ActionMenu from '../../shared/rewind-ui/components/ActionMenu';
import Icon from '../../shared/rewind-ui/components/Icon';
import locales from '../../shared/rewind-ui/locales';
import {space} from '../../shared/rewind-ui/theme/tokens';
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
        <ReactNative.View
          style={{width: '100%', alignItems: 'flex-end', paddingHorizontal: space.xl}}
        >
          <ActionMenu
            label={locales.LYRIC_SETTINGS}
            actions={[
              ...(hasTrans
                ? [
                    {
                      title: showTrans ? locales.HIDE_TRANS : locales.SHOW_TRANS,
                      icon: showTrans ? 'translate-off' : 'translate',
                      run: changeShowTrans,
                    },
                  ]
                : []),
              {
                title: locales.LYRIC_DECREASE_FONT,
                icon: 'format-font-size-decrease',
                disabled: lyricFontSize <= 1,
                run: () => changeFontSize(lyricFontSize - 1),
              },
              {
                title: locales.LYRIC_INCREASE_FONT,
                icon: 'format-font-size-increase',
                disabled: lyricFontSize >= 36,
                run: () => changeFontSize(lyricFontSize + 1),
              },
            ]}
          >
            <Icon name="cog-outline" color="#fff" size={20} />
          </ActionMenu>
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

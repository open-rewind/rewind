import {DisplayThemeContext} from '@openrewind/core';
import * as React from 'react';
import * as ReactNative from 'react-native';

import buttons from './buttons';
import ControlIcon from './ControlIcon';
import type {ControlIconProps} from './ControlIcon';
import type {PlayerState, PlayState} from '../../shared/rewind-ui/player/types';
const u = {
  playing: {
    name: buttons.PAUSE.name,
  },
  paused: {
    name: buttons.PLAY.name,
  },
};
class PlayButton extends React.PureComponent<
  Omit<ControlIconProps, 'name'> & {
    playState: PlayState;
    loadState: PlayerState['loadState'];
    spinSize?: number;
  }
> {
  static contextType = DisplayThemeContext;

  render() {
    const themeColors = this.context as React.ContextType<typeof DisplayThemeContext>;

    const {
      playState,
      disabled,
      loadState,
      color,
      onPress,
      onLongPress,
      style,
      size = 55,
      spinSize = 50,
    } = this.props;
    if (loadState === 'failed')
      return (
        <ControlIcon
          name="refresh"
          accessibilityLabel="重试播放"
          color={color ?? themeColors.text}
          onPress={onPress}
          onLongPress={onLongPress}
          style={style}
          size={size * 0.84}
        />
      );
    if (loadState === 'ready') {
      return (
        <ControlIcon
          accessibilityLabel={playState === 'playing' ? '暂停' : '播放'}
          color={color}
          name={u[playState].name}
          size={size}
          onPress={onPress}
          onLongPress={onLongPress}
          disabled={disabled}
          style={style}
        />
      );
    }
    return (
      <ReactNative.View
        accessible
        accessibilityLabel="正在准备播放"
        accessibilityState={{busy: true}}
        style={[
          {
            alignItems: 'center',
            justifyContent: 'center',
            width: size + 12,
          },
          style,
        ]}
      >
        <ReactNative.ActivityIndicator size={spinSize} color={color ?? themeColors.text} />
      </ReactNative.View>
    );
  }
}
export default PlayButton;

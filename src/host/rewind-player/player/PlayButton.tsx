import * as React from 'react';
import * as ReactNative from 'react-native';
import * as components from '../../shared/rewind-ui/components/index';
import buttons from './buttons';
import ControlIcon from './ControlIcon';
import type {ControlIconProps} from './ControlIcon';
import type {PlayerState, PlayState} from '../../shared/rewind-ui/player/types';
import TouchableScale from '../../shared/rewind-ui/components/TouchableScale';
import Text from '../../shared/rewind-ui/components/Text';
import {palette} from '../../shared/rewind-ui/theme/constants';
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
  render() {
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
        <TouchableScale
          accessibilityRole="button"
          accessibilityLabel="重试播放"
          onPress={onPress}
          onLongPress={onLongPress}
          style={[
            {
              minWidth: Math.max(48, size + 12),
              minHeight: 48,
              alignItems: 'center',
              justifyContent: 'center',
            },
            style,
          ]}
        >
          <Text style={{color: color ?? palette.text}}>重试</Text>
        </TouchableScale>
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
        <components.Spinkit size={spinSize} />
      </ReactNative.View>
    );
  }
}
export default PlayButton;

import Pager from '../../shared/rewind-ui/components/Pager';
import * as React from 'react';
import * as ReactNative from 'react-native';
import tabIcons from '../../shared/rewind-ui/theme/tabIcons';
import buttons from './buttons';
import styles from './styles';
import ControlIcon from './ControlIcon';
import type {PlayState} from '../../shared/rewind-ui/player/types';
interface Props {
  capabilities: {social: boolean; record: boolean; radio: boolean};
  animatedOpacity: ReactNative.Animated.Value;
  onLike(): void;
  onComment(): void;
  onDetail(): void;
  onFmMode(): void;
  onTimer(): void;
  onCheck(): void;
  showLyric: boolean;
  color?: ReactNative.ColorValue;
  isFM: boolean;
  isLike: boolean;
  likePending?: boolean;
  playState: PlayState;
}
class ExtraPlaybackControls extends React.PureComponent<Props> {
  render() {
    const props = this.props;
    const {
      animatedOpacity,
      onLike,
      onComment,
      onDetail,
      onFmMode,
      onTimer,
      onCheck,
      showLyric,
      color,
      isFM,
      isLike,
    } = props;
    return (
      <ReactNative.Animated.View
        style={[
          styles.totalTool,
          {
            opacity: animatedOpacity,
          },
        ]}
      >
        <Pager
          style={{
            flex: 1,
            height: '100%',
          }}
        >
          <ReactNative.View
            style={{
              flex: 1,
              height: '100%',
              width: '100%',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexDirection: 'row',
              paddingHorizontal: 45,
            }}
          >
            {props.capabilities.social && (
              <ControlIcon
                accessibilityLabel={isLike ? '取消喜欢' : '喜欢'}
                name={isLike === true ? buttons.HEART.name : buttons.HEART_OFF.name}
                onPress={onLike}
                busy={props.likePending}
                color={showLyric ? '#fff' : color}
                size={23}
              />
            )}
            {props.capabilities.social && (
              <ControlIcon
                accessibilityLabel="评论"
                name={buttons.COMMENT.name}
                onPress={onComment}
                color={color}
                size={23}
              />
            )}
            <ControlIcon
              accessibilityLabel="歌曲更多操作"
              name={buttons.MORE.name}
              onPress={onDetail}
              color={showLyric ? '#fff' : color}
              size={23}
            />
          </ReactNative.View>
          <ReactNative.View
            style={{
              flex: 1,
              height: '100%',
              width: '100%',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexDirection: 'row',
              paddingHorizontal: 45,
            }}
          >
            <ControlIcon
              accessibilityLabel="定时停止"
              name={buttons.TIMER.name}
              onPress={onTimer}
              color={color}
              size={23}
            />
            {props.capabilities.record && (
              <ControlIcon
                accessibilityLabel="记录播放次数"
                name={buttons.CHECK.name}
                onPress={onCheck}
                color={color}
                size={24}
              />
            )}
            {props.capabilities.radio && (
              <ControlIcon
                accessibilityLabel="私人电台"
                name={tabIcons.FM.name}
                onPress={onFmMode}
                color={color}
                style={[
                  {
                    opacity: 0.7,
                  },
                  isFM === true && {
                    opacity: 1,
                  },
                ]}
                size={23}
              />
            )}
          </ReactNative.View>
        </Pager>
      </ReactNative.Animated.View>
    );
  }
}
export default ExtraPlaybackControls;

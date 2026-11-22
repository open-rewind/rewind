import {toast} from '../../../../shared/rewind-ui/native/toast';
import * as React from 'react';
import * as ReactNative from 'react-native';
import * as components from '../../../../shared/rewind-ui/components/index';
import * as constants from '../../../../shared/rewind-ui/theme/constants';
import names from '../../../../shared/rewind-ui/events/names';
import icons from '../../../../shared/rewind-ui/theme/icons';
import * as events from '../../../../shared/rewind-ui/events/index';
import type {Subscription} from '../../../../shared/rewind-ui/events/Emitter';
import {getContext} from '../../../../shared/rewind-ui/runtime';
interface Profile {
  avatarUrl: string;
  nickname?: string;
  page: string;
}
class ProfileHeader extends React.PureComponent<{
  onAccount(page: string): void;
  onLogin(): void;
  nativeOffset: {y: ReactNative.Animated.Value};
}> {
  sub!: Subscription;
  stop?: () => void;
  easterEgg = function (e?: string) {
    toast(`你好啊，${e}`);
  };
  renderAvatars = (profiles: Profile[]) => {
    const props = this.props;
    const {onAccount, nativeOffset} = props;
    return profiles.map((e, r) => {
      if (e) {
        return (
          <ReactNative.TouchableNativeFeedback
            key={r}
            onPress={function () {
              return onAccount(e.page);
            }}
            onLongPress={() => {
              return this.easterEgg(e.nickname);
            }}
          >
            <ReactNative.View style={m.con}>
              {e.avatarUrl && (
                <ReactNative.Animated.Image
                  style={[
                    m.avatar,
                    {
                      transform: [
                        {
                          translateY: nativeOffset.y.interpolate({
                            inputRange: [-constants.DEVICE_WIDTH, 0],
                            outputRange: [-constants.DEVICE_WIDTH / 2 + 100 * r, 0],
                            extrapolate: 'clamp',
                          }),
                        },
                        {
                          translateX: nativeOffset.y.interpolate({
                            inputRange: [-constants.DEVICE_WIDTH, 0],
                            outputRange: [0.35 * constants.DEVICE_WIDTH - 30, 0],
                            extrapolate: 'clamp',
                          }),
                        },
                        {
                          scale: nativeOffset.y.interpolate({
                            inputRange: [-constants.DEVICE_WIDTH, 0],
                            outputRange: [2, 1],
                            extrapolate: 'clamp',
                          }),
                        },
                      ],
                    },
                  ]}
                  source={{
                    uri: e.avatarUrl,
                  }}
                />
              )}
              {Boolean(e.nickname) && (
                <ReactNative.Animated.Text
                  style={[
                    m.nickname,
                    {
                      opacity: nativeOffset.y.interpolate({
                        inputRange: [-60, 0],
                        outputRange: [0, 1],
                        extrapolate: 'clamp',
                      }),
                    },
                  ]}
                >
                  {e.nickname}
                </ReactNative.Animated.Text>
              )}
            </ReactNative.View>
          </ReactNative.TouchableNativeFeedback>
        );
      }
    });
  };
  componentDidMount() {
    const ctx = getContext();
    this.sub = events.emitter.addListener(names.UserLogined, () => this.forceUpdate());
    this.stop = ctx.ui.subscribe(() => this.forceUpdate());
  }
  componentWillUnmount() {
    this.sub.remove?.();
    this.stop?.();
  }
  render() {
    const ctx = getContext();
    const pages = ctx.ui.pages('account');
    const accounts = ctx.get('catalogAccounts')?.list() ?? [];
    const data = pages.flatMap(({id}): Profile[] => {
      const account = accounts.find(({page}) => page === id);
      const profile = account?.snapshot().profile;
      if (!profile?.avatarUrl) return [];
      return [
        {
          page: id,
          avatarUrl: account?.avatar?.(profile.avatarUrl) ?? profile.avatarUrl,
          nickname: profile.nickname,
        },
      ];
    });
    return (
      <ReactNative.Animated.View style={m.container}>
        {this.renderAvatars(data)}
        {data.length < pages.length && (
          <ReactNative.View style={m.con}>
            <components.Icon
              name={data.length ? icons.ACCOUNT_PLUS : icons.ACCOUNT}
              accessibilityLabel="登录音乐平台"
              size={40}
              onPress={this.props.onLogin}
              style={{
                marginLeft: 10,
              }}
            />
          </ReactNative.View>
        )}
      </ReactNative.Animated.View>
    );
  }
}
const m = ReactNative.StyleSheet.create({
  container: {
    width: '100%',
    marginTop: 50,
    marginBottom: 15,
    alignItems: 'flex-start',
  },
  con: {
    width: '100%',
    paddingHorizontal: 20,
    paddingVertical: 15,
    flexDirection: 'row',
    alignItems: 'center',
  },
  nickname: {
    color: '#fff',
    marginLeft: 10,
    fontSize: 16,
    fontWeight: 'bold',
  },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
  },
});
export default ProfileHeader;

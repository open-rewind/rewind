import _neteaseImage from '../../assets/images/netease.png';
import _qqmusicImage from '../../assets/images/qqmusic.png';
import * as constants from '../theme/constants';
import * as React from 'react';
import * as ReactNative from 'react-native';
import * as Scrolling from './../components/Scrolling';
import * as Index from '../components/index';
import Text from '../components/Text';
import providers from '../services/providers';
import locales from '../locales/index';
import type {ScreenProps} from '../navigation/types';
import type {OnlineProvider} from '../services/providers';
import {enabledPlatforms} from '../features/account/platforms';
import {getContext} from '../runtime';
class InitialLogin extends React.Component<ScreenProps<'InitialLogin'>> {
  unsubscribe?: () => void;
  componentDidMount() {
    const dispose = getContext().sources.subscribe(() => this.forceUpdate());
    this.unsubscribe = () => {
      void dispose();
    };
  }
  componentWillUnmount() {
    this.unsubscribe?.();
  }
  goTo = (e: OnlineProvider) => {
    this.props.navigation.navigate(e === providers.netEase ? 'NeteaseLogin' : 'QQMusicLogin');
  };
  render() {
    return (
      <Index.PageContainer
        title={locales.LOG_IN}
        goBack={() => {
          return this.props.navigation.goBack();
        }}
        headerStyle={{
          marginBottom: 30,
        }}
      >
        <Scrolling.SpringScrollView>
          <ReactNative.View style={b.con}>
            {enabledPlatforms().map((provider) =>
              React.createElement(p, {
                key: provider,
                label: provider === providers.netEase ? locales.NETEASE_MUSIC : locales.QQ_MUSIC,
                source: {uri: provider === providers.netEase ? _neteaseImage : _qqmusicImage},
                onPress: () => this.goTo(provider),
              }),
            )}
          </ReactNative.View>
        </Scrolling.SpringScrollView>
      </Index.PageContainer>
    );
  }
}
const p = function ({
  onPress,
  source,
  label,
}: {
  onPress(): void;
  source: ReactNative.ImageSourcePropType;
  label: string;
}) {
  return (
    <Index.TouchableBorderless accessibilityLabel={label} onPress={onPress} style={b.iconCon}>
      <ReactNative.View style={{alignItems: 'center', gap: 12}}>
        <ReactNative.Image style={b.icon} source={source} />
        <Text>{label}</Text>
      </ReactNative.View>
    </Index.TouchableBorderless>
  );
};
const b = ReactNative.StyleSheet.create({
  con: {
    height: constants.DEVICE_HEIGHT - (40 + constants.STATUS_BAR_HEIGHT),
    width: constants.DEVICE_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconCon: {
    marginBottom: 100,
  },
  icon: {
    height: 35,
    width: 35,
  },
});
export default InitialLogin;

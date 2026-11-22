import * as constants from '../../../shared/rewind-ui/theme/constants';
import * as React from 'react';
import * as ReactNative from 'react-native';
import * as Scrolling from '../../../shared/rewind-ui/components/Scrolling';
import * as Index from '../../../shared/rewind-ui/components/index';
import Text from '../../../shared/rewind-ui/components/Text';
import locales from '../../../shared/rewind-ui/locales/index';
import type {ScreenProps} from '../../../shared/rewind-ui/navigation/types';
import {getContext} from '../../../shared/rewind-ui/runtime';
class InitialLogin extends React.Component<ScreenProps<'InitialLogin'>> {
  unsubscribe?: () => void;
  componentDidMount() {
    this.unsubscribe = getContext().ui.subscribe(() => this.forceUpdate());
  }
  componentWillUnmount() {
    this.unsubscribe?.();
  }
  render() {
    const {ui} = getContext();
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
            {ui.pages('account').map((page) =>
              React.createElement(p, {
                key: page.id,
                label: page.title,
                source: page.image ? {uri: page.image} : undefined,
                onPress: () => ui.navigate(page.id),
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
  source?: ReactNative.ImageSourcePropType;
  label: string;
}) {
  return (
    <Index.TouchableBorderless accessibilityLabel={label} onPress={onPress} style={b.iconCon}>
      <ReactNative.View style={{alignItems: 'center', gap: 12}}>
        {source && <ReactNative.Image style={b.icon} source={source} />}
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

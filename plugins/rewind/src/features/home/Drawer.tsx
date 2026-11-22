import * as React from 'react';
import * as ReactNative from 'react-native';
import * as reactNativeSpringScrollview from '../../../../shared/rewind-ui/components/Scrolling';
import * as components from '../../../../shared/rewind-ui/components/index';
import * as utils from '../../../../shared/rewind-ui/utils/index';
import AccountRow from '../../../../shared/catalog-ui/AccountRow';
import icons from '../../../../shared/rewind-ui/theme/icons';
import locales from '../../../../shared/rewind-ui/locales';
import DrawerActions from './DrawerActions';
import type {Navigation} from '../../../../shared/rewind-ui/navigation/types';
import {getContext} from '../../../../shared/rewind-ui/runtime';
class Drawer extends React.PureComponent<{navigation: Navigation; onClose(): void}> {
  stop?: () => unknown;

  componentDidMount() {
    this.stop = getContext().ui.subscribe(() => this.forceUpdate());
  }

  componentWillUnmount() {
    this.stop?.();
  }
  render() {
    const navigation = this.props.navigation;
    return (
      <ReactNative.View
        style={{
          flex: 1,
          backgroundColor: '#303636',
        }}
      >
        <components.Background />
        <reactNativeSpringScrollview.SpringScrollView>
          <ReactNative.View style={styles.account}>
            {getContext().ui.pages('account').length > 0 && (
              <AccountRow
                title={locales.MANAGE_ACCOUNTS}
                icon={icons.ACCOUNT_MUSIC_OUTLINE}
                onPress={() => {
                  this.props.onClose();
                  navigation.navigate('InitialLogin');
                }}
              />
            )}
          </ReactNative.View>
          <DrawerActions
            about={function () {
              return navigation.navigate('About');
            }}
            settings={function () {
              return navigation.navigate('Settings');
            }}
            onClose={this.props.onClose}
            timer={function () {
              return utils.stopTimer.open();
            }}
            feature={function () {
              return navigation.navigate('FeaturePage');
            }}
          />
        </reactNativeSpringScrollview.SpringScrollView>
      </ReactNative.View>
    );
  }
}
const styles = ReactNative.StyleSheet.create({
  account: {marginTop: 50, marginBottom: 12, marginHorizontal: 16},
});
export default Drawer;

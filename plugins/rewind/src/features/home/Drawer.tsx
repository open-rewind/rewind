import * as React from 'react';
import * as ReactNative from 'react-native';
import * as reactNativeSpringScrollview from '../../components/Scrolling';
import * as components from '../../components/index';
import * as utils from '../../utils/index';
import ProfileHeader from '../account/ProfileHeader';
import DrawerActions from './DrawerActions';
import type {Navigation} from '../../navigation/types';
import {getContext} from '../../runtime';
class Drawer extends React.PureComponent<{navigation: Navigation; onClose(): void}> {
  _nativeOffset = {
    x: new ReactNative.Animated.Value(0),
    y: new ReactNative.Animated.Value(0),
  };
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
        <reactNativeSpringScrollview.SpringScrollView
          onNativeContentOffsetExtract={this._nativeOffset}
        >
          <ProfileHeader
            onLogin={() => navigation.navigate('InitialLogin')}
            onAccount={(id) => {
              this.props.onClose();
              getContext().ui.navigate(id);
            }}
            nativeOffset={this._nativeOffset}
          />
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
export default Drawer;

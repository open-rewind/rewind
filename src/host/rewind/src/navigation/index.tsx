import React from 'react';
import type {Context} from '@openrewind/core';
import {NavigationContainer, DarkTheme, DefaultTheme} from '@react-navigation/native';
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import {navigationRef} from '../../../shared/rewind-ui/utils/universalNavigator';
import Home, {type HomeTab} from '../screens/Home';
import Skin from '../screens/Skin';
import About from '../screens/About';
import Settings from '../screens/Settings';
import CachePage from '../screens/CachePage';
import WebViewPage from '../screens/WebViewPage';
import Tip from '../screens/Tip';
import LanguagePage from '../screens/LanguagePage';
import FeaturePage from '../screens/FeaturePage';
import MusicNotificationPage from '../screens/MusicNotificationPage';

import type {AppRoutes} from '../../../shared/rewind-ui/navigation/types';
import {ReducedMotionContext} from '../../../shared/rewind-ui/theme/motion';
import {displayColors} from '../../../shared/rewind-ui/theme/artworkColors';
import {PluginPage, synchronizePluginStack, usePluginNavigation} from './PluginPages';
const Stack = createNativeStackNavigator<AppRoutes>();

export default function Navigation({
  ctx,
  tab,
  onHomeChange,
  animationEnabled = true,
  statusBarHidden = false,
  light,
}: {
  ctx: Context;
  tab: HomeTab;
  onHomeChange(isHome: boolean): void;
  animationEnabled?: boolean;
  statusBarHidden?: boolean;
  light: boolean;
}) {
  const reducedMotion = React.useContext(ReducedMotionContext);
  const [ready, setReady] = React.useState(false);
  usePluginNavigation(ctx, ready);
  return (
    <NavigationContainer
      ref={navigationRef}
      theme={light ? DefaultTheme : DarkTheme}
      onReady={() => setReady(true)}
      onStateChange={() => {
        synchronizePluginStack(ctx);
        onHomeChange(navigationRef.getCurrentRoute()?.name === 'Home');
      }}
    >
      <Stack.Navigator
        screenLayout={({children}) => (
          <React.Fragment key={String(light)}>{children}</React.Fragment>
        )}
        screenOptions={{
          headerShown: false,
          statusBarStyle: light ? 'dark' : 'light',
          statusBarHidden,
          contentStyle: {backgroundColor: displayColors(light).page},
          animation: animationEnabled && !reducedMotion ? 'slide_from_right' : 'none',
        }}
      >
        <Stack.Screen name="Home">{() => <Home tab={tab} />}</Stack.Screen>
        <Stack.Screen
          name="PluginPage"
          component={PluginPage}
          getId={({params}) => params.instance}
        />
        <Stack.Screen name="Skin" component={Skin} />
        <Stack.Screen name="About" component={About} />
        <Stack.Screen name="Settings">
          {({navigation}) => <Settings navigation={navigation} />}
        </Stack.Screen>
        <Stack.Screen name="CachePage">
          {({navigation}) => <CachePage navigation={navigation} />}
        </Stack.Screen>
        <Stack.Screen name="WebViewPage" component={WebViewPage} />
        <Stack.Screen name="Tip" component={Tip} />
        <Stack.Screen name="LanguagePage" component={LanguagePage} />
        <Stack.Screen name="FeaturePage" component={FeaturePage} />
        <Stack.Screen name="MusicNotificationPage">
          {({navigation}) => <MusicNotificationPage navigation={navigation} />}
        </Stack.Screen>
      </Stack.Navigator>
    </NavigationContainer>
  );
}

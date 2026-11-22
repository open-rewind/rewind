import React from 'react';
import type {Context} from '@openrewind/core';
import {NavigationContainer, DarkTheme} from '@react-navigation/native';
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import {navigationRef} from '../utils/universalNavigator';
import Home from '../screens/Home';
import Skin from '../screens/Skin';
import About from '../screens/About';
import Settings from '../screens/Settings';
import InitialLogin from '../screens/InitialLogin';
import CachePage from '../screens/CachePage';
import WebViewPage from '../screens/WebViewPage';
import Tip from '../screens/Tip';
import LanguagePage from '../screens/LanguagePage';
import FeaturePage from '../screens/FeaturePage';
import OrderPage from '../screens/OrderPage';
import MusicNotificationPage from '../screens/MusicNotificationPage';

import type {AppRoutes} from './types';
import {ReducedMotionContext} from '../theme/motion';
import {PluginPage, synchronizePluginStack, usePluginNavigation} from './PluginPages';
const Stack = createNativeStackNavigator<AppRoutes>();

export default function Navigation({
  ctx,
  animationEnabled = true,
  statusBarHidden = false,
}: {
  ctx: Context;
  animationEnabled?: boolean;
  statusBarHidden?: boolean;
}) {
  const reducedMotion = React.useContext(ReducedMotionContext);
  const [ready, setReady] = React.useState(false);
  usePluginNavigation(ctx, ready);
  return (
    <NavigationContainer
      ref={navigationRef}
      theme={DarkTheme}
      onReady={() => setReady(true)}
      onStateChange={() => synchronizePluginStack(ctx)}
    >
      <Stack.Navigator
        screenOptions={{
          headerShown: false,
          statusBarStyle: 'light',
          statusBarHidden,
          contentStyle: {backgroundColor: '#000'},
          animation: animationEnabled && !reducedMotion ? 'slide_from_right' : 'none',
        }}
      >
        <Stack.Screen name="Home" component={Home} />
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
        <Stack.Screen name="InitialLogin" component={InitialLogin} />
        <Stack.Screen name="CachePage">
          {({navigation}) => <CachePage navigation={navigation} />}
        </Stack.Screen>
        <Stack.Screen name="WebViewPage" component={WebViewPage} />
        <Stack.Screen name="Tip" component={Tip} />
        <Stack.Screen name="LanguagePage" component={LanguagePage} />
        <Stack.Screen name="FeaturePage" component={FeaturePage} />
        <Stack.Screen name="OrderPage">
          {({navigation}) => <OrderPage navigation={navigation} />}
        </Stack.Screen>
        <Stack.Screen name="MusicNotificationPage">
          {({navigation}) => <MusicNotificationPage navigation={navigation} />}
        </Stack.Screen>
      </Stack.Navigator>
    </NavigationContainer>
  );
}

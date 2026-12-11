import React from 'react';
import {DeviceEventEmitter, View} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import {SafeAreaView} from 'react-native-safe-area-context';
import type {Context} from '@openrewind/core';
import {
  NavigationContainer,
  DarkTheme,
  DefaultTheme,
  type NavigationState,
} from '@react-navigation/native';
import {createBottomTabNavigator} from '@react-navigation/bottom-tabs';
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import {navigationRef} from '../../../shared/rewind-ui/utils/universalNavigator';
import Home, {HomeTabBar, tabs, type HomeTab} from '../screens/Home';
import Skin from '../screens/Skin';
import About from '../screens/About';
import Settings from '../screens/Settings';
import AudioQuality from '../screens/AudioQuality';
import CachePage from '../screens/CachePage';
import WebViewPage from '../screens/WebViewPage';
import Tip from '../screens/Tip';
import LanguagePage from '../screens/LanguagePage';
import MusicSourceScreen from '../screens/MusicSource';
import MusicNotificationPage from '../screens/MusicNotificationPage';

import type {AppRoutes} from '../../../shared/rewind-ui/navigation/types';
import {ReducedMotionContext} from '../../../shared/rewind-ui/theme/motion';
import {displayColors} from '../../../shared/rewind-ui/theme/artworkColors';
import {PluginPage, synchronizePluginStack, usePluginNavigation} from './PluginPages';
import {device} from '../../../shared/rewind-ui/native/info';
import {closePlayer} from '../../../shared/rewind-ui/player/commands';
const Stack = createNativeStackNavigator<AppRoutes>();
const Tabs = createBottomTabNavigator<Record<HomeTab, undefined>>();
const utilityScreens = new Set([
  'Settings',
  'MusicSource',
  'AudioQuality',
  'CachePage',
  'MusicNotificationPage',
  'LanguagePage',
  'Skin',
  'About',
]);

function Navigation({
  ctx,
  onBottomInset,
  showBottomBar,
  miniHeight,
  light,
}: {
  ctx: Context;
  onBottomInset(height: number): void;
  showBottomBar: boolean;
  miniHeight: number;
  light: boolean;
}) {
  const [ready, setReady] = React.useState(false);
  const previous = React.useRef<NavigationState>(undefined);
  usePluginNavigation(ctx, ready);
  React.useEffect(() => {
    if (!ready) return;
    let active = true;
    let reading = false;
    let pending = false;
    const read = async () => {
      if (reading) {
        pending = true;
        return;
      }
      reading = true;
      try {
        while (active) {
          const text = await device.takeSharedText();
          if (!active || text == null) break;
          closePlayer();
          ctx.rewindUi.navigate('TrackLink', {text});
        }
      } catch (error) {
        if (active) ctx.rewindUi.reportError(error);
      } finally {
        reading = false;
        if (active && pending) {
          pending = false;
          void read();
        }
      }
    };
    const listener = DeviceEventEmitter.addListener('rewind.sharedText', read);
    void read();
    return () => {
      active = false;
      listener.remove();
    };
  }, [ctx, ready]);
  return (
    <NavigationContainer
      ref={navigationRef}
      theme={{
        ...(light ? DefaultTheme : DarkTheme),
        colors: {
          ...(light ? DefaultTheme : DarkTheme).colors,
          background: displayColors(light).page,
          card: displayColors(light).bar,
          border: displayColors(light).border,
          primary: displayColors(light).accent,
          text: displayColors(light).text,
        },
      }}
      onReady={() => {
        previous.current = navigationRef.getRootState();
        setReady(true);
      }}
      onStateChange={(state) => {
        if (!state) return;
        synchronizePluginStack(ctx, state, previous.current);
        previous.current = state;
      }}
    >
      <Tabs.Navigator
        initialRouteName="home"
        backBehavior="history"
        screenOptions={{headerShown: false}}
        tabBar={({state, navigation}) => {
          const tab = state.routes[state.index];
          const page = tab.state?.routes[tab.state.index ?? 0];
          const instance =
            page?.name === 'PluginPage'
              ? ctx.ui
                  .stack(tab.name)
                  .find(({key}) => key === (page.params as AppRoutes['PluginPage']).instance)
              : undefined;
          const showTabs =
            showBottomBar &&
            !(page && utilityScreens.has(page.name)) &&
            instance?.page.id !== 'plugins';
          const pageColor = displayColors(light).page;
          return (
            <View pointerEvents="box-none" style={{backgroundColor: pageColor}}>
              {showBottomBar && (showTabs || miniHeight > 0) && (
                <LinearGradient
                  pointerEvents="none"
                  colors={[pageColor + '00', pageColor]}
                  style={{position: 'absolute', left: 0, right: 0, top: -20, height: 20}}
                />
              )}
              {showBottomBar && <View style={{height: miniHeight}} />}
              <SafeAreaView
                edges={showBottomBar ? ['bottom', 'left', 'right'] : []}
                onLayout={({nativeEvent}) => onBottomInset(nativeEvent.layout.height)}
              >
                {showTabs && (
                  <HomeTabBar
                    current={state.routes[state.index].name as HomeTab}
                    onChange={(next) => {
                      const route = state.routes.find(({name}) => name === next)!;
                      const event = navigation.emit({
                        type: 'tabPress',
                        target: route.key,
                        canPreventDefault: true,
                      });
                      if (!event.defaultPrevented && state.routes[state.index] !== route)
                        navigation.navigate(next);
                    }}
                  />
                )}
              </SafeAreaView>
            </View>
          );
        }}
      >
        {tabs.map(({id}) => (
          <Tabs.Screen key={id} name={id}>
            {() => <TabStack tab={id} light={light} />}
          </Tabs.Screen>
        ))}
      </Tabs.Navigator>
    </NavigationContainer>
  );
}

export default React.memo(Navigation);

function TabStack({tab, light}: {tab: HomeTab; light: boolean}) {
  const reducedMotion = React.useContext(ReducedMotionContext);
  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
        contentStyle: {backgroundColor: displayColors(light).page},
        animation: reducedMotion ? 'none' : 'slide_from_right',
      }}
    >
      <Stack.Screen name="Home">{() => <Home tab={tab} />}</Stack.Screen>
      <Stack.Screen
        name="PluginPage"
        component={PluginPage}
        getId={({params}) => params.instance}
      />
      <Stack.Screen name="Skin" component={Skin} />
      <Stack.Screen name="AudioQuality" component={AudioQuality} />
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
      <Stack.Screen name="MusicSource" component={MusicSourceScreen} />
      <Stack.Screen name="MusicNotificationPage">
        {({navigation}) => <MusicNotificationPage navigation={navigation} />}
      </Stack.Screen>
    </Stack.Navigator>
  );
}

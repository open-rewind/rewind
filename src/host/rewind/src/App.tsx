// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import React, {useEffect, useState, useSyncExternalStore} from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Pressable,
  StatusBar,
  Text,
  View,
  useColorScheme,
} from 'react-native';
import {SafeAreaProvider, SafeAreaView} from 'react-native-safe-area-context';
import {MenuProvider} from 'react-native-popup-menu';
import {PluginView, type Context} from '@openrewind/core';
import {mergeSettings} from '../../shared/rewind-ui/settings/merge';
import {storage} from '../../shared/rewind-ui/storage';
import {defaultSettings} from '../../shared/rewind-ui/settings/defaults';
import names from '../../shared/rewind-ui/events/names';
import {emitter} from '../../shared/rewind-ui/events';
import keys from '../../shared/rewind-ui/storage/keys';
import {extractKeyValue} from '../../shared/rewind-ui/utils';
import {errorMessage} from '../../shared/rewind-ui/utils/types';
import Navigation from './navigation';
import {MotionProvider} from '../../shared/rewind-ui/theme/motion';
import {HomeTabBar, type HomeTab} from './screens/Home';
import {palette} from '../../shared/rewind-ui/theme/constants';
import {displayColors} from '../../shared/rewind-ui/theme/artworkColors';

export default function App({ctx}: {ctx: Context}) {
  const light = useColorScheme() === 'light';
  const backgroundColor = displayColors(light).page;
  const [settings, setSettings] = useState(defaultSettings);
  const [bottomPadding, setBottomPadding] = useState(0);
  const [ready, setReady] = useState(false);
  const [failure, setFailure] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const [tab, setTab] = useState<HomeTab>('library');
  const [isHome, setIsHome] = useState(true);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboardVisible(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardVisible(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  useSyncExternalStore(
    (listener) => ctx.ui.subscribe(listener),
    () => ctx.ui.getRevision(),
  );
  useEffect(() => {
    let active = true;
    const load = async () => {
      setFailure(undefined);
      try {
        let saved: unknown;
        try {
          saved = await storage.load({key: keys.settings});
        } catch (error) {
          if (!(error instanceof Error && error.name === 'NotFoundError')) throw error;
          saved = defaultSettings;
          await storage.save({key: keys.settings, data: saved});
        }
        const next = mergeSettings(saved, defaultSettings);
        if (!active) return;
        setSettings(next);
        setBottomPadding(next.bottomPadding.subtitle);
        setReady(true);
        emitter.emit(names.SetHomeState, {autoSetPlaylistOrder: next.autoSetPlaylistOrder.on});
      } catch (error) {
        if (active) setFailure('读取设置失败：' + errorMessage(error));
      }
    };
    void load();
    const settingsSubscription = emitter.addListener(names.SettingsChanged, load);
    const paddingSubscription = emitter.addListener(names.BottomPaddingChange, setBottomPadding);
    return () => {
      active = false;
      settingsSubscription.remove();
      paddingSubscription.remove();
    };
  }, [attempt]);
  const values = extractKeyValue(settings, 'on');
  const showTabs = isHome && !keyboardVisible;
  if (!ready || failure)
    return (
      <View
        style={{
          flex: 1,
          backgroundColor,
          alignItems: 'center',
          justifyContent: 'center',
          gap: 20,
        }}
      >
        {failure ? (
          <>
            <Text style={{color: palette.text}}>{failure}</Text>
            <Pressable onPress={() => setAttempt((value) => value + 1)}>
              <Text style={{color: palette.text, padding: 16}}>重试</Text>
            </Pressable>
          </>
        ) : (
          <ActivityIndicator color={palette.accent} />
        )}
      </View>
    );
  return (
    <MotionProvider>
      <MenuProvider backHandler>
        <SafeAreaProvider style={{flex: 1, backgroundColor}}>
          <StatusBar
            hidden={values.hideStatusBar}
            barStyle={light ? 'dark-content' : 'light-content'}
          />
          <Navigation
            ctx={ctx}
            tab={tab}
            onHomeChange={setIsHome}
            animationEnabled={!values.disabledRouterTransition}
            statusBarHidden={values.hideStatusBar}
            light={light}
          />
          <SafeAreaView
            edges={keyboardVisible ? [] : ['bottom', 'left', 'right']}
            style={{backgroundColor}}
          >
            {ctx.ui.entries('rewind.player').map((entry) => (
              <PluginView
                key={entry.id}
                entry={entry}
                params={{
                  settings: values,
                  bottomPaddingValue: bottomPadding,
                  showMiniPlayer: !keyboardVisible,
                  light,
                }}
              />
            ))}
            {showTabs && <HomeTabBar key={String(light)} current={tab} onChange={setTab} />}
          </SafeAreaView>
          {ctx.ui.entries('rewind.track-menus').map((entry) => (
            <PluginView key={`${entry.id}:${light}`} entry={entry} params={{settings: values}} />
          ))}
        </SafeAreaProvider>
      </MenuProvider>
    </MotionProvider>
  );
}

// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import React, {useEffect, useMemo, useState, useSyncExternalStore} from 'react';
import {
  ActivityIndicator,
  Appearance,
  Keyboard,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
  useColorScheme,
} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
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
import {palette} from '../../shared/rewind-ui/theme/constants';
import {displayColors} from '../../shared/rewind-ui/theme/artworkColors';
import {readAppearance} from '../../shared/rewind-ui/settings/preferences';
import {device} from '../../shared/rewind-ui/native/info';

export default function App({ctx}: {ctx: Context}) {
  const light = useColorScheme() === 'light';
  const backgroundColor = displayColors(light).page;
  const [settings, setSettings] = useState(defaultSettings);
  const [bottomInset, setBottomInset] = useState(0);
  const [miniHeight, setMiniHeight] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [ready, setReady] = useState(false);
  const [failure, setFailure] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  useEffect(() => {
    device.setNavigationBarAppearance(light && !expanded);
  }, [expanded, light]);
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
        const appearance = await readAppearance();
        if (!active) return;
        Appearance.setColorScheme(appearance);
        setSettings(next);
        setReady(true);
        emitter.emit(names.SetHomeState, {autoSetPlaylistOrder: next.autoSetPlaylistOrder.on});
      } catch (error) {
        if (active) setFailure('读取设置失败：' + errorMessage(error));
      }
    };
    void load();
    const settingsSubscription = emitter.addListener(names.SettingsChanged, load);
    return () => {
      active = false;
      settingsSubscription.remove();
    };
  }, [attempt]);
  const values = useMemo(() => extractKeyValue(settings, 'on'), [settings]);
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
            hidden={false}
            barStyle={light && !expanded ? 'dark-content' : 'light-content'}
          />
          <View
            style={{flex: 1}}
            importantForAccessibility={expanded ? 'no-hide-descendants' : 'auto'}
          >
            <Navigation
              ctx={ctx}
              light={light}
              miniHeight={miniHeight}
              showBottomBar={!keyboardVisible}
              onBottomInset={setBottomInset}
            />
          </View>
          <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
            {ctx.ui.entries('rewind.player').map((entry) => (
              <PluginView
                key={entry.id}
                entry={entry}
                params={{
                  settings: values,
                  bottomInset,
                  onMiniHeightChange: setMiniHeight,
                  onExpandedChange: setExpanded,
                  showMiniPlayer: !keyboardVisible,
                  light,
                }}
              />
            ))}
          </View>
          {ctx.ui.entries('rewind.track-menus').map((entry) => (
            <PluginView key={entry.id} entry={entry} params={{settings: values}} />
          ))}
        </SafeAreaProvider>
      </MenuProvider>
    </MotionProvider>
  );
}

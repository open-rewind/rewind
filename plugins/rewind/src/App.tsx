// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import React, {useEffect, useState, useSyncExternalStore} from 'react';
import {ActivityIndicator, Pressable, StatusBar, Text, View} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {MenuProvider} from 'react-native-popup-menu';
import {PluginView, type Context} from '@openrewind/core';
import {mergeSettings} from './settings/merge';
import {storage} from './storage';
import * as modals from './modals';
import {defaultSettings} from './settings/defaults';
import names from './events/names';
import {emitter} from './events';
import keys from './storage/keys';
import {extractKeyValue} from './utils';
import {errorMessage} from './utils/types';
import Navigation from './navigation';
import {MotionProvider} from './theme/motion';

export default function App({ctx}: {ctx: Context}) {
  const [settings, setSettings] = useState(defaultSettings);
  const [bottomPadding, setBottomPadding] = useState(0);
  const [ready, setReady] = useState(false);
  const [failure, setFailure] = useState<string>();
  const [attempt, setAttempt] = useState(0);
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
  if (!ready || failure)
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: '#000',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 20,
        }}
      >
        {failure ? (
          <>
            <Text style={{color: '#fff'}}>{failure}</Text>
            <Pressable onPress={() => setAttempt((value) => value + 1)}>
              <Text style={{color: '#fff', padding: 16}}>重试</Text>
            </Pressable>
          </>
        ) : (
          <ActivityIndicator color="#fff" />
        )}
      </View>
    );
  return (
    <MotionProvider>
      <MenuProvider backHandler>
        <SafeAreaProvider style={{flex: 1, backgroundColor: '#000'}}>
          <StatusBar hidden={values.hideStatusBar} barStyle="light-content" />
          <Navigation
            ctx={ctx}
            animationEnabled={!values.disabledRouterTransition}
            statusBarHidden={values.hideStatusBar}
          />
          {ctx.ui.entries('rewind.player').map((entry) => (
            <PluginView
              key={entry.id}
              entry={entry}
              params={{settings: values, bottomPaddingValue: bottomPadding}}
            />
          ))}
          <modals.LongPressModal />
          <modals.DetailModal
            cloneThroughLinking={values.cloneThroughLinking}
            isRound={values.isRound}
          />
          <modals.CollectModal />
          <modals.SavePicModal />
        </SafeAreaProvider>
      </MenuProvider>
    </MotionProvider>
  );
}

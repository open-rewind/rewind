// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import * as React from 'react';
import * as ReactNative from 'react-native';
import * as jsxRuntime from 'react/jsx-runtime';
import * as jsxDevRuntime from 'react/jsx-dev-runtime';
import * as Cordis from 'cordis';
import * as Core from '@openrewind/core';
import * as Music from '@openrewind/music';
import * as zod from 'zod';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {PluginRuntime} from './PluginRuntime';
import type {PluginRecord} from '@openrewind/core';
import {nativeModules} from './nativeModules';
import {initializeHost} from './host';

interface NativePackages {
  catalog(): Promise<string>;
  installBundled(id: string): Promise<void>;
  list(): Promise<string>;
  pick(): Promise<string | null>;
  install(uri: string): Promise<string>;
  setEnabled(id: string, enabled: boolean): Promise<void>;
  setConfig(id: string, config: string): Promise<void>;
  uninstall(id: string): Promise<void>;
  restoreDefaults(): Promise<void>;
}
const native = ReactNative.NativeModules.RewindPluginPackages as NativePackages;
export function createRuntime() {
  return new PluginRuntime(
    {
      catalog: async () => JSON.parse(await native.catalog()),
      installBundled: (id) => native.installBundled(id),
      async list(): Promise<PluginRecord[]> {
        return JSON.parse(await native.list());
      },
      pick: () => native.pick(),
      async install(uri) {
        await native.install(uri);
      },
      setEnabled: (id, enabled) => native.setEnabled(id, enabled),
      setConfig: (id, config) => native.setConfig(id, JSON.stringify(config)),
      uninstall: (id) => native.uninstall(id),
      restoreDefaults: () => native.restoreDefaults(),
    },
    {
      ...nativeModules,
      react: React,
      'react/jsx-runtime': jsxRuntime,
      'react/jsx-dev-runtime': jsxDevRuntime,
      'react-native': ReactNative,
      cordis: Cordis,
      '@openrewind/core': Core,
      '@openrewind/music': Music,
      zod,
      '@react-native-async-storage/async-storage': AsyncStorage,
    },
    initializeHost,
  );
}

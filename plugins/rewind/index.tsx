// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import App from './src/App';
import {abortConsumer, bindContext} from './src/runtime';
import {initializeStorage} from './src/storage';
import {initializeTimers} from './src/native/timer';
import {emitter} from './src/events';
import PlayerLayer from './src/player/PlayerLayer';
import {HomePage, homePageId} from './src/navigation/PluginPages';
import {provideRewindUi} from './src/navigation/contributions';

export const manifest = {
  id: 'org.openrewind.rewind',
  name: '倒带界面',
  version: '1.0.0',
  apiVersion: 3,
} as const;
export const name = manifest.id;
export const inject = ['ui', 'storage', 'sources'];

export async function apply(ctx: Context) {
  const unbind = bindContext(ctx);
  let stopStorage: (() => Promise<void>) | undefined;
  try {
    stopStorage = await initializeStorage(ctx);
    provideRewindUi(ctx);
    const stopTimers = initializeTimers(ctx);
    ctx.ui.registerPage({id: homePageId, title: '首页', order: -100, component: HomePage});
    ctx.ui.declareSlot('rewind.player');
    ctx.inject(['queue', 'playback'], (child) => {
      child.ui.registerSlot('rewind.player', {id: 'rewind.player', component: PlayerLayer});
    });
    const removeRoot = ctx.ui.registerRoot(App);
    ctx.effect(() => async () => {
      abortConsumer();
      await removeRoot();
      await stopTimers();
      await stopStorage!();
      emitter.all.clear();
      unbind();
    });
  } catch (error) {
    await stopStorage?.();
    unbind();
    throw error;
  }
}

// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import App from './src/App';
import {abortConsumer, bindContext} from '../shared/rewind-ui/runtime';
import {initializeStorage} from '../shared/rewind-ui/storage';
import {emitter} from '../shared/rewind-ui/events';
import {HomePage, homePageId} from './src/navigation/PluginPages';
import {provideRewindUi} from '../shared/rewind-ui/navigation/contributions';

export const manifest = {
  id: 'org.openrewind.rewind',
  name: '倒带界面',
  version: '1.0.0',
  apiVersion: 3,
} as const;
export const name = manifest.id;
export const inject = ['ui', 'storage'];

export async function apply(ctx: Context) {
  const unbind = bindContext(ctx);
  let stopStorage: (() => Promise<void>) | undefined;
  try {
    stopStorage = await initializeStorage(ctx);
    provideRewindUi(ctx);
    ctx.ui.registerPage({id: homePageId, title: '首页', order: -100, component: HomePage});
    ctx.ui.declareSlot('rewind.home');
    ctx.ui.declareSlot('rewind.drawer');
    ctx.ui.declareSlot('rewind.player');
    ctx.ui.declareSlot('rewind.track-menus');
    const removeRoot = ctx.ui.registerRoot(App);
    ctx.effect(() => async () => {
      abortConsumer();
      await removeRoot();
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

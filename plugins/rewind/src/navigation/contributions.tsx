// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {ComponentType} from 'react';
import type {Context, PageEntry} from '@openrewind/core';
import {bindAppEvents, emitter} from '../events/Emitter';
import {bindModalEvents, modalEvents} from '../modals/commands';
import {bindPlaybackCommands, commands} from '../player/commands';
import {abortConsumer, bindContext} from '../runtime';
import {bindStorage, storage} from '../storage';
import {MotionProvider} from '../theme/motion';
import {bindNavigator, navigationRef} from '../utils/universalNavigator';
import type {AppRoutes, NavigateArgs, ScreenProps} from './types';

interface RewindUi {
  readonly storage: typeof storage;
  readonly events: typeof emitter;
  readonly modals: typeof modalEvents;
  readonly playbackCommands: typeof commands;
  navigate(...args: NavigateArgs): void;
}

declare module 'cordis' {
  interface Context {
    rewindUi: RewindUi;
  }
}

export function provideRewindUi(ctx: Context) {
  function navigate(...args: NavigateArgs) {
    const [id, params] = args;
    if (ctx.ui.pages().some((page) => page.id === id)) {
      ctx.ui.navigate(id, params);
    } else if (navigationRef.isReady() && navigationRef.getRootState()?.routeNames.includes(id)) {
      navigationRef.navigate(...args);
    }
  }
  ctx.provide('rewindUi', {
    storage,
    events: emitter,
    modals: modalEvents,
    playbackCommands: commands,
    navigate,
  });
  ctx.effect(() => bindNavigator(navigate));
}

export function connectRewindView(ctx: Context) {
  const ui = ctx.rewindUi;
  const disconnect = [
    bindContext(ctx),
    bindStorage(ui.storage),
    bindAppEvents(ui.events),
    bindModalEvents(ui.modals),
    bindPlaybackCommands(ui.playbackCommands),
    bindNavigator(ui.navigate),
  ];
  return () => disconnect.reverse().forEach((release) => release());
}

export function registerRewindScreen<K extends keyof AppRoutes>(
  ctx: Context,
  id: K,
  options: Pick<PageEntry, 'title' | 'location' | 'order'>,
  Screen: ComponentType<ScreenProps<K>>,
) {
  return ctx.ui.registerPage({
    id,
    location: 'hidden',
    ...options,
    fullScreen: true,
    component({params}) {
      return (
        <MotionProvider>
          <Screen
            navigation={{navigate: ctx.rewindUi.navigate, goBack: () => void ctx.ui.back()}}
            route={{key: id, name: id as Extract<K, string>, params} as ScreenProps<K>['route']}
          />
        </MotionProvider>
      );
    },
  });
}

export function registerRewindViews(ctx: Context, register: () => (() => Promise<void>)[]) {
  ctx.effect(() => {
    const disconnect = connectRewindView(ctx);
    try {
      const remove = register();
      return async () => {
        abortConsumer();
        await Promise.all(remove.map((unregister) => unregister()));
        disconnect();
      };
    } catch (error) {
      disconnect();
      throw error;
    }
  });
}

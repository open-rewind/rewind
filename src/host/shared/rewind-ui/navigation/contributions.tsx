// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {ComponentType} from 'react';
import type {Context, PageEntry} from '@openrewind/core';
import {bindAppEvents, emitter} from '../events/Emitter';
import {bindModalEvents, modalEvents} from '../modals/commands';
import {bindPlaybackCommands, commands} from '../player/commands';
import {abortConsumer, bindContext, isConsumerActive} from '../runtime';
import {bindStorage, storage} from '../storage';
import {MotionProvider} from '../theme/motion';
import {bindNavigator, navigationRef} from '../utils/universalNavigator';
import {toast} from '../native/toast';
import {errorMessage} from '../utils/types';
import type {AppRoutes, NavigateArgs, ScreenProps} from './types';
import {audioQuality} from '../settings/audioQuality';

interface RewindUi {
  readonly storage: typeof storage;
  readonly events: typeof emitter;
  readonly modals: typeof modalEvents;
  readonly playbackCommands: typeof commands;
  readonly audioQuality: typeof audioQuality;
  reportError(error: unknown): void;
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
    const page = ctx.ui
      .pages()
      .find(
        (entry) => entry.id === id || (entry.route?.name === id && entry.route.accepts(params)),
      );
    if (page) {
      ctx.ui.navigate(page.id, params);
    } else if (navigationRef.isReady()) {
      const state = navigationRef.getRootState();
      const active = state?.routes[state.index]?.state;
      if (active?.routeNames?.includes(id))
        navigationRef.dispatch({type: 'NAVIGATE', payload: {name: id, params}, target: active.key});
    }
  }
  ctx.provide('rewindUi', {
    storage,
    events: emitter,
    modals: modalEvents,
    playbackCommands: commands,
    audioQuality,
    reportError: (error) => toast(errorMessage(error)),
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
  options: Pick<PageEntry, 'title' | 'location' | 'order' | 'image'> & {
    accepts?: (params: unknown) => boolean;
  },
  Screen: ComponentType<ScreenProps<K>>,
) {
  const {accepts, ...page} = options;
  return ctx.ui.registerPage({
    id: accepts ? `${ctx.pluginId}.${id}` : id,
    location: 'hidden',
    ...page,
    route: accepts ? {name: id, accepts} : undefined,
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
    const disconnect = isConsumerActive() ? undefined : connectRewindView(ctx);
    try {
      const remove = register();
      return async () => {
        if (disconnect) abortConsumer();
        await Promise.all(remove.map((unregister) => unregister()));
        disconnect?.();
      };
    } catch (error) {
      disconnect?.();
      throw error;
    }
  });
}

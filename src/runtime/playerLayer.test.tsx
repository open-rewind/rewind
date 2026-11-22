// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {expect, jest, test} from '@jest/globals';
import {createElement, useCallback, useLayoutEffect, useSyncExternalStore} from 'react';
import renderer, {act} from 'react-test-renderer';
import {Context, PluginView} from '@openrewind/core';
import * as ui from '../../plugins/ui';
import * as music from '../../plugins/music-services';
import * as queue from '../../plugins/queue';
import * as playback from '../../plugins/playback';
import * as history from '../../plugins/history';
import type {PlayerProps} from '../../plugins/shared/rewind-ui/player/types';
import type {SessionSnapshot} from '@openrewind/music';

Object.assign(globalThis, {IS_REACT_ACT_ENVIRONMENT: true});
const events: string[] = [];
let openQueue: () => void;
let controls: {play(): Promise<void>; pause(): Promise<void>};
jest.unstable_mockModule('../../plugins/rewind-player/player/index', () => ({
  default: (props: PlayerProps) => {
    openQueue = () => props.setDisplayNowPlaying(true);
    controls = {play: () => props.ctx.playback.play(), pause: () => props.ctx.playback.pause()};
    useLayoutEffect(() => {
      events.push('player mounted');
      return () => {
        events.push('player unmounted');
      };
    }, []);
    return createElement('Player');
  },
}));
jest.unstable_mockModule('../../plugins/rewind-player/modals/NowPlayingModal', () => ({
  default: ({show}: {show: boolean}) => {
    useLayoutEffect(() => {
      if (!show) return;
      events.push('queue opened');
      return () => {
        events.push('queue closed');
      };
    }, [show]);
    return show ? createElement('QueueModal', {testID: 'queue-modal'}) : null;
  },
}));
jest.unstable_mockModule('../../plugins/rewind-player/modals/ChangePlaylistModal', () => ({
  default: () => null,
}));
jest.unstable_mockModule('../../plugins/shared/rewind-ui/native/toast', () => ({toast: jest.fn()}));
const {default: PlayerLayer} = await import('../../plugins/rewind-player/player/PlayerLayer');

function Root({ctx, autoRestore = false}: {ctx: Context; autoRestore?: boolean}) {
  useSyncExternalStore(
    useCallback((listener) => ctx.ui.subscribe(listener), [ctx]),
    useCallback(() => ctx.ui.getRevision(), [ctx]),
  );
  const entry = ctx.ui.entries('rewind.player')[0];
  return entry ? (
    <PluginView
      entry={entry}
      params={{
        settings: {autoLoadLastPlayedTracks: autoRestore, isRound: true},
        bottomPaddingValue: 0,
      }}
    />
  ) : null;
}

test.each(['playback', 'history'] as const)(
  '停用 %s 按依赖撤回界面，历史停用后仍可控制当前会话',
  async (dependency) => {
    events.length = 0;
    const ctx = new Context();
    ctx.provide('storage', {
      get: async <T,>(_key: string, fallback: T) => fallback,
      set: async () => {},
      delete: async () => {},
    });
    await ctx.use(ui).await();
    await ctx.use(music).await();
    await ctx.use(queue).await();
    const playbackFiber = ctx.use(playback);
    await playbackFiber.await();
    const historyFiber = ctx.use(history);
    await historyFiber.await();
    const owner = ctx.extend({pluginId: 'rewind'});
    let playerScope!: ReturnType<Context['inject']>;
    await owner.inject(['ui', 'storage', 'sources'], (outer) => {
      outer.ui.declareSlot('rewind.player');
      playerScope = outer.inject(['queue', 'playback'], (child) => {
        child.ui.registerSlot('rewind.player', {id: 'rewind.player', component: PlayerLayer});
      });
    });
    await playerScope;
    let sessionState: SessionSnapshot = {status: 'ready', positionMs: 0};
    const listeners = new Set<() => void>();
    const setStatus = (status: SessionSnapshot['status']) => {
      sessionState = {...sessionState, status};
      for (const listener of listeners) listener();
    };
    const release = jest.fn<() => void>();
    await ctx.inject(['sources', 'backends'], (scope) => {
      scope.sources.register({
        id: 'third.party',
        name: 'Third',
        search: async () => ({tracks: []}),
        resolve: async () => ({kind: 'test', payload: 'one'}),
      });
      scope.backends.register({
        id: 'test',
        name: 'Test',
        supports: () => true,
        prepare: async () => ({
          snapshot: () => sessionState,
          subscribe: (listener) => {
            listeners.add(listener);
            return () => {
              listeners.delete(listener);
            };
          },
          play: () => setStatus('playing'),
          pause: () => setStatus('paused'),
          seek: () => {},
          dispose: release,
        }),
      });
    });
    ctx.queue.replace([
      {ref: {sourceId: 'third.party', trackId: 'one'}, title: 'Song', artists: []},
    ]);
    const snapshot = ctx.queue.snapshot();
    await ctx.playback.play();
    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<Root ctx={ctx} />);
    });
    await act(async () => {
      openQueue();
    });
    expect(events).toEqual(['player mounted', 'queue opened']);
    expect(tree.root.findAllByProps({testID: 'queue-modal'})).toHaveLength(1);
    let stopping!: Promise<void>;
    await act(async () => {
      stopping = (dependency === 'playback' ? playbackFiber : historyFiber).dispose();
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    });
    await stopping;
    if (dependency === 'playback') {
      expect(tree.toJSON()).toBeNull();
      expect(events).toEqual([
        'player mounted',
        'queue opened',
        'player unmounted',
        'queue closed',
      ]);
      expect(release).toHaveBeenCalledTimes(1);
    } else {
      expect(events).toEqual(['player mounted', 'queue opened']);
      expect(tree.root.findAllByProps({testID: 'queue-modal'})).toHaveLength(1);
      expect(ctx.playback.snapshot().status).toBe('playing');
      await controls.pause();
      expect(ctx.playback.snapshot().status).toBe('paused');
      await controls.play();
      expect(ctx.playback.snapshot().status).toBe('playing');
      expect(release).not.toHaveBeenCalled();
    }
    expect(ctx.queue.snapshot()).toBe(snapshot);
    await act(async () => {
      tree.unmount();
    });
    await ctx.fiber.dispose();
  },
);

test.each([false, true])('历史稍后启用只在队列为空时恢复（已有队列：%s）', async (hasQueue) => {
  const ctx = new Context();
  await ctx.use(ui).await();
  await ctx.use(music).await();
  await ctx.use(queue).await();
  await ctx.use(playback).await();
  await ctx.inject(['ui', 'queue', 'playback'], (owner) => {
    owner.ui.declareSlot('rewind.player');
    owner.ui.registerSlot('rewind.player', {id: 'rewind.player', component: PlayerLayer});
  });
  const current = {
    ref: {sourceId: 'third.party', trackId: 'current'},
    title: 'Current',
    artists: [],
  };
  const saved = {ref: {sourceId: 'third.party', trackId: 'saved'}, title: 'Saved', artists: []};
  if (hasQueue) ctx.queue.replace([current]);
  const restore = jest.fn(async () => {
    ctx.queue.replace([saved]);
  });
  let tree!: renderer.ReactTestRenderer;
  await act(async () => {
    tree = renderer.create(<Root ctx={ctx} autoRestore />);
  });
  expect(restore).not.toHaveBeenCalled();
  let provider!: ReturnType<Context['use']>;
  await act(async () => {
    provider = ctx.use({
      apply(owner: Context) {
        owner.provide('history', {restore});
      },
    });
    await provider.await();
  });
  expect(restore).toHaveBeenCalledTimes(hasQueue ? 0 : 1);
  expect(ctx.queue.snapshot().entries[0].track.ref.trackId).toBe(hasQueue ? 'current' : 'saved');
  await act(async () => {
    await provider.dispose();
  });
  expect(ctx.ui.entries('rewind.player')).toHaveLength(1);
  await act(async () => {
    tree.unmount();
  });
  await ctx.fiber.dispose();
});

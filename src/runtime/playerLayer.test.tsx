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
import type {PlayerProps} from '../../plugins/rewind/src/player/types';

Object.assign(globalThis, {IS_REACT_ACT_ENVIRONMENT: true});
const events: string[] = [];
let openQueue: () => void;
jest.unstable_mockModule('../../plugins/rewind/src/player/index', () => ({
  default: (props: PlayerProps) => {
    openQueue = () => props.setDisplayNowPlaying(true);
    useLayoutEffect(() => {
      events.push('player mounted');
      return () => {
        events.push('player unmounted');
      };
    }, []);
    return createElement('Player');
  },
}));
jest.unstable_mockModule('../../plugins/rewind/src/modals/NowPlayingModal', () => ({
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
jest.unstable_mockModule('../../plugins/rewind/src/modals/ChangePlaylistModal', () => ({
  default: () => null,
}));
jest.unstable_mockModule('../../plugins/rewind/src/native/toast', () => ({toast: jest.fn()}));
const {default: PlayerLayer} = await import('../../plugins/rewind/src/player/PlayerLayer');

function Root({ctx}: {ctx: Context}) {
  useSyncExternalStore(
    useCallback((listener) => ctx.ui.subscribe(listener), [ctx]),
    useCallback(() => ctx.ui.getRevision(), [ctx]),
  );
  const entry = ctx.ui.entries('rewind.player')[0];
  return entry ? (
    <PluginView
      entry={entry}
      params={{settings: {autoLoadLastPlayedTracks: false, isRound: true}, bottomPaddingValue: 0}}
    />
  ) : null;
}

test.each(['playback', 'history'] as const)(
  '停用 %s 时真实 React 卸载播放器和已打开队列弹层，队列仍由服务保留',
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
      playerScope = outer.inject(['queue', 'playback', 'history'], (child) => {
        child.ui.registerSlot('rewind.player', {id: 'rewind.player', component: PlayerLayer});
      });
    });
    await playerScope;
    ctx.queue.replace([
      {ref: {sourceId: 'third.party', trackId: 'one'}, title: 'Song', artists: []},
    ]);
    const snapshot = ctx.queue.snapshot();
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
    expect(tree.toJSON()).toBeNull();
    expect(events).toEqual(['player mounted', 'queue opened', 'player unmounted', 'queue closed']);
    expect(ctx.queue.snapshot()).toBe(snapshot);
    await act(async () => {
      tree.unmount();
    });
    await ctx.fiber.dispose();
  },
);

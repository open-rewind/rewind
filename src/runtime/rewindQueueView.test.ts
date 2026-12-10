// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {expect, jest, test} from '@jest/globals';
import {createContext} from 'react';
import {Context} from '@openrewind/core';
import * as queue from '../host/queue';
import {getPlayerQueue, toTrack} from '../host/shared/catalog-ui/services/cordisTracks';
import {bindContext} from '../host/shared/rewind-ui/runtime';

const details = jest.fn();
jest.unstable_mockModule('react-native', () => ({
  Animated: {
    Value: class {
      interpolate() {
        return 0;
      }
    },
  },
  StyleSheet: {create: (styles: unknown) => styles},
  View: 'View',
  Modal: 'Modal',
  TouchableOpacity: 'TouchableOpacity',
}));
jest.unstable_mockModule('../host/shared/rewind-ui/modals/commands', () => ({
  choosePlaylist: jest.fn(),
  savePicture: jest.fn(),
  showTrackDetails: details,
  subscribeModal: jest.fn(),
}));
jest.unstable_mockModule('../host/shared/rewind-ui/features/tracks/SongRow', () => ({
  default: 'SongRow',
}));
jest.unstable_mockModule('../host/shared/rewind-ui/components/FadingEdge', () => ({
  default: 'FadingEdge',
}));
jest.unstable_mockModule('../host/shared/rewind-ui/components/Artwork', () => ({
  default: 'Artwork',
}));
jest.unstable_mockModule('../host/rewind-player/modals/QueueDrag', () => ({default: 'QueueDrag'}));
jest.unstable_mockModule('../host/shared/rewind-ui/components/Scrolling', () => ({
  LargeList: 'LargeList',
}));
jest.unstable_mockModule('../host/shared/rewind-ui/components', () => ({
  Background: 'Background',
  HeaderBar: 'HeaderBar',
  Icon: 'Icon',
  Title: 'Title',
}));
jest.unstable_mockModule('../host/shared/rewind-ui/components/Text', () => ({
  default: 'Text',
}));
jest.unstable_mockModule('../host/shared/rewind-ui/theme/constants', () => ({
  ITEM_HEIGHT: 50,
  STATUS_BAR_HEIGHT: 20,
  palette: {surface: '#222', elevated: '#333', accent: '#ddd', text: '#fff', secondaryText: '#aaa'},
}));
jest.unstable_mockModule('../host/shared/rewind-ui/theme/motion', () => ({
  motion: {},
  ReducedMotionContext: createContext(true),
}));
jest.unstable_mockModule('../host/shared/rewind-ui/utils', () => ({
  filterHelper: {quickSearch: jest.fn()},
}));
jest.unstable_mockModule('../host/shared/rewind-ui/storage', () => ({
  storage: {load: jest.fn()},
}));
jest.unstable_mockModule('../host/shared/rewind-ui/native/dimensions', () => ({
  default: {get: () => 0},
}));
jest.unstable_mockModule('../host/shared/rewind-ui/native/language', () => ({
  default: {language: 'zh_CN'},
}));
const {default: NowPlayingModal} = await import('../host/rewind-player/modals/NowPlayingModal');
const {default: HistorySelection} = await import('../host/rewind-library/history/HistorySelection');

test('队列过滤后仍按队列条目选中/删除重复歌曲，详情使用该行来源', async () => {
  const ctx = new Context();
  await ctx.use(queue).await();
  const play = jest.fn(async () => {});
  ctx.provide('playback', {play});
  const stop = bindContext(ctx);
  const netease = toTrack({api: 'netEase', id: 1, name: 'Netease'});
  const qq = toTrack({api: 'qqMusic', songmid: 'same', name: 'QQ'});
  ctx.queue.replace([netease, qq, qq]);
  const entries = ctx.queue.snapshot().entries;
  const projected = getPlayerQueue(ctx);
  const modal = new NowPlayingModal({
    data: projected.tracks,
    api: 'netEase',
    index: 0,
    songItem: projected.songItem,
    show: false,
    order: ctx.queue.snapshot().order,
    shuffle: ctx.queue.snapshot().shuffle,
    repeat: ctx.queue.snapshot().repeat,
    setDisplayNowPlaying: jest.fn(),
  });
  modal.playFiltedMusic(projected.tracks[2], 'qqMusic');
  expect(ctx.queue.snapshot().currentId).toBe(entries[2].entryId);
  expect(play).toHaveBeenCalledTimes(1);
  const extra = modal.getSongRowExtra(projected.tracks[2], 2);
  extra.detail?.();
  expect(details).toHaveBeenLastCalledWith({song: projected.tracks[2], index: 2, api: 'qqMusic'});
  modal.deleteFromQueue(projected.tracks[2], 2);
  expect(ctx.queue.snapshot().entries).toEqual(entries.slice(0, 2));
  stop();
  await ctx.fiber.dispose();
});

test('历史多选跟随歌曲身份，列表重排后删除和混合插入仍命中原选择', async () => {
  const ctx = new Context();
  await ctx.use(queue).await();
  ctx.provide('playback', {play: async () => {}});
  const stop = bindContext(ctx);
  const first = {api: 'netEase', id: 1, name: 'Netease'};
  const third = {api: 'third.party', id: 'opaque', name: 'Third'};
  const removed = jest.fn();
  const selected = new HistorySelection({
    tracks: {netEase: [first], 'third.party': [third]},
    titles: {},
    isOpen: true,
    onClosed: jest.fn(),
    onDelete: removed,
  });
  selected.setState = (update) => {
    const patch = typeof update === 'function' ? update(selected.state, selected.props) : update;
    selected.state = {...selected.state, ...patch};
  };
  selected.onChecked(0, 'netEase');
  selected.onChecked(0, 'third.party');
  selected.props.tracks.netEase.unshift({api: 'netEase', id: 2, name: 'Newly played'});
  expect(selected.selectedTracks()).toEqual([first, third]);
  selected.addToPlay();
  expect(ctx.queue.snapshot().entries.map(({track}) => track.ref)).toEqual([
    toTrack(first).ref,
    toTrack(third).ref,
  ]);
  selected.onChecked(1, 'netEase');
  selected.onChecked(0, 'third.party');
  selected.onDelete();
  expect(removed).toHaveBeenLastCalledWith([first, third]);
  stop();
  await ctx.fiber.dispose();
});

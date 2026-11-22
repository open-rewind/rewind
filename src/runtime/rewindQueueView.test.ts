// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {expect, jest, test} from '@jest/globals';
import {createContext} from 'react';
import {Context} from '@openrewind/core';
import * as queue from '../../plugins/queue';
import {getPlayerQueue, toTrack} from '../../plugins/shared/catalog-ui/services/cordisTracks';
import {subscribePlaybackCommands} from '../../plugins/shared/rewind-ui/player/commands';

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
jest.unstable_mockModule('../../plugins/shared/rewind-ui/modals/commands', () => ({
  choosePlaylist: jest.fn(),
  savePicture: jest.fn(),
  showTrackDetails: details,
  subscribeModal: jest.fn(),
}));
jest.unstable_mockModule('../../plugins/shared/rewind-ui/features/tracks/SongRow', () => ({
  default: 'SongRow',
}));
jest.unstable_mockModule('../../plugins/shared/rewind-ui/components/FadingEdge', () => ({
  default: 'FadingEdge',
}));
jest.unstable_mockModule('../../plugins/shared/rewind-ui/components/Scrolling', () => ({
  LargeList: 'LargeList',
}));
jest.unstable_mockModule('../../plugins/shared/rewind-ui/components', () => ({
  Background: 'Background',
  HeaderBar: 'HeaderBar',
  Icon: 'Icon',
  Title: 'Title',
}));
jest.unstable_mockModule('../../plugins/shared/rewind-ui/components/Text', () => ({
  default: 'Text',
}));
jest.unstable_mockModule('../../plugins/shared/rewind-ui/theme/constants', () => ({
  ITEM_HEIGHT: 50,
  STATUS_BAR_HEIGHT: 20,
}));
jest.unstable_mockModule('../../plugins/shared/rewind-ui/theme/motion', () => ({
  motion: {},
  ReducedMotionContext: createContext(true),
}));
jest.unstable_mockModule('../../plugins/shared/rewind-ui/utils', () => ({
  filterHelper: {quickSearch: jest.fn()},
}));
jest.unstable_mockModule('../../plugins/shared/rewind-ui/storage', () => ({
  storage: {load: jest.fn()},
}));
jest.unstable_mockModule('../../plugins/shared/rewind-ui/native/dimensions', () => ({
  default: {get: () => 0},
}));
jest.unstable_mockModule('../../plugins/shared/rewind-ui/native/language', () => ({
  default: {language: 'zh_CN'},
}));
const {default: NowPlayingModal} =
  await import('../../plugins/rewind-player/modals/NowPlayingModal');
const {default: HistorySelection} =
  await import('../../plugins/rewind-library/history/HistorySelection');

test('队列过滤后仍按队列条目选中/删除重复歌曲，详情使用该行来源', async () => {
  const ctx = new Context();
  await ctx.use(queue).await();
  const netease = toTrack({api: 'netEase', id: 1, name: 'Netease'});
  const qq = toTrack({api: 'qqMusic', songmid: 'same', name: 'QQ'});
  ctx.queue.replace([netease, qq, qq]);
  const projected = getPlayerQueue(ctx);
  const modal = new NowPlayingModal({
    data: projected.tracks,
    api: 'netEase',
    index: 0,
    songItem: projected.songItem,
    show: false,
    isRound: true,
    setDisplayNowPlaying: jest.fn(),
  });
  const played = jest.fn(),
    removed = jest.fn();
  const stop = subscribePlaybackCommands({play: played, insert: jest.fn(), remove: removed});
  modal.playFiltedMusic(projected.tracks[2], 'qqMusic');
  expect(played).toHaveBeenLastCalledWith(
    expect.objectContaining({song: projected.tracks[2], index: 2, api: 'qqMusic'}),
  );
  const extra = modal.getSongRowExtra(projected.tracks[2], 2);
  extra.detail?.();
  expect(details).toHaveBeenLastCalledWith({song: projected.tracks[2], index: 2, api: 'qqMusic'});
  modal.deleteFromQueue(projected.tracks[2], 2);
  expect(removed).toHaveBeenLastCalledWith({item: projected.tracks[2], api: 'qqMusic'});
  stop();
  await ctx.fiber.dispose();
});

test('历史多选跟随歌曲身份，列表重排后删除和混合插入仍命中原选择', () => {
  const first = {api: 'netEase', id: 1, name: 'Netease'};
  const third = {api: 'third.party', id: 'opaque', name: 'Third'};
  const removed = jest.fn(),
    inserted = jest.fn();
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
  const stop = subscribePlaybackCommands({play: jest.fn(), insert: inserted, remove: jest.fn()});
  selected.addToPlay();
  expect(inserted).toHaveBeenLastCalledWith(expect.objectContaining({data: [first, third]}));
  selected.onChecked(1, 'netEase');
  selected.onChecked(0, 'third.party');
  selected.onDelete();
  expect(removed).toHaveBeenLastCalledWith([first, third]);
  stop();
});

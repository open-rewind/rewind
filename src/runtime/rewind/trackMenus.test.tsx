// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {afterEach, beforeEach, expect, jest, test} from '@jest/globals';
import React from 'react';
import {Context} from '@openrewind/core';
import type {NeteaseCatalog} from '@openrewind/music';
import * as music from '../../host/music-services';
import {bindContext} from '../../host/shared/rewind-ui/runtime';
import type {TrackFields} from '../../host/shared/catalog-ui/services/track';

const Host = ({children}: {children?: React.ReactNode}) =>
  React.createElement('View', {}, children);
const toast = jest.fn();
const navigate = jest.fn();
const insertTracks = jest.fn<(options: {onInserted?(): void}) => void>();
const download = jest.fn();
const playMV = jest.fn();
const openURL = jest.fn<() => Promise<void>>().mockResolvedValue();

jest.unstable_mockModule('react-native', () => ({
  View: Host,
  Modal: Host,
  Image: Host,
  ScrollView: Host,
  Pressable: Host,
  TouchableOpacity: Host,
  TouchableWithoutFeedback: Host,
  ActivityIndicator: Host,
  Text: Host,
  StyleSheet: {create: <T,>(value: T) => value, hairlineWidth: 1},
  Alert: {alert: jest.fn()},
  Share: {share: jest.fn()},
  Linking: {openURL},
}));
jest.unstable_mockModule('react-native-safe-area-context', () => ({SafeAreaView: Host}));
jest.unstable_mockModule('@react-native-clipboard/clipboard', () => ({
  default: {setString: jest.fn()},
}));
jest.unstable_mockModule('react-native-animatable', () => ({View: Host}));
jest.unstable_mockModule('../../host/shared/rewind-ui/components/index', () => ({
  Background: Host,
  Icon: Host,
  Selectable: Host,
  TouchableBorderless: Host,
}));
jest.unstable_mockModule('../../host/shared/rewind-ui/components/Text', () => ({
  default: Host,
}));
jest.unstable_mockModule('../../host/shared/rewind-ui/modals/ActionRow', () => ({
  default: Host,
}));
jest.unstable_mockModule('../../host/shared/rewind-ui/theme/constants', () => ({
  COLORS: {secondary: 'gray'},
  palette: {surface: '#fff', border: '#ccc'},
  DEVICE_WIDTH: 400,
}));
jest.unstable_mockModule('../../host/shared/rewind-ui/theme/motion', () => ({
  ReducedMotionContext: React.createContext(false),
  motion: {state: 0},
}));
jest.unstable_mockModule('../../host/shared/rewind-ui/native/toast', () => ({toast}));
jest.unstable_mockModule('../../host/shared/rewind-ui/native/language', () => ({
  default: {language: 'zh_CN'},
}));
jest.unstable_mockModule('../../host/shared/rewind-ui/native/mediaStore', () => ({
  default: {deleteAudio: jest.fn()},
}));
jest.unstable_mockModule('../../host/shared/rewind-ui/player/commands', () => ({
  closePlayer: jest.fn(),
  insertTracks,
}));
jest.unstable_mockModule('../../host/shared/rewind-ui/player/videoActions', () => ({
  default: {playMV},
}));
jest.unstable_mockModule('../../host/shared/catalog-ui/services/download', () => ({
  default: {download},
}));
jest.unstable_mockModule('../../host/shared/rewind-ui/utils/index', () => ({
  universalNavigator: {navigate},
  parseArtist: () => '歌手',
  usable: (value: unknown) => value !== undefined,
}));

const {default: Detail} = await import('../../host/rewind-player/modals/DetailModal');
const {default: LongPress} = await import('../../host/rewind-player/modals/LongPressModal');
const {subscribeModal} = await import('../../host/shared/rewind-ui/modals/commands');
function prepare<T extends React.Component>(component: T): T {
  component.setState = (update) => {
    component.state = {
      ...component.state,
      ...(typeof update === 'function' ? update(component.state, component.props) : update),
    };
  };
  return component;
}
let ctx: Context;
let unbind: () => void;
beforeEach(async () => {
  jest.clearAllMocks();
  ctx = new Context();
  await ctx.use(music).await();
  unbind = bindContext(ctx);
});
afterEach(async () => {
  unbind();
  await ctx.fiber.dispose();
});
const third: TrackFields = {
  sourceRef: {sourceId: 'test.apple', trackId: 'one'},
  api: 'qqMusic',
  id: 1,
  mid: 'qq-lookalike',
  name: '第三方',
  singer: [{name: '歌手', mid: 'artist'}],
  album: {name: '专辑', mid: 'album'},
  mv: {vid: 'video'},
};

test('第三方曲目进入队列时保留来源引用，未声明的平台操作无法执行', async () => {
  const detail = prepare(new Detail({ctx}));
  detail.getData({song: third, api: 'netEase', playlistId: 42});
  expect(detail.state.tools.map((tool) => tool.action)).toEqual(['queue']);
  expect(detail.state.mvid).toBeNull();
  expect(detail.state.playlistId).toBeNull();
  detail.onComment();
  detail.onAlbum();
  detail.onSingleArtist({mid: 'artist', name: '歌手'});
  detail.onDownload();
  detail.onMV();
  expect(navigate).not.toHaveBeenCalled();
  expect(download).not.toHaveBeenCalled();
  expect(playMV).not.toHaveBeenCalled();
  const insertion = detail.insertToQueue();
  await detail.insertToQueue();
  await insertion;
  expect(insertTracks).toHaveBeenCalledTimes(1);
  expect(insertTracks).toHaveBeenCalledWith({
    api: 'test.apple',
    tracks: [{...third, api: 'test.apple'}],
    onInserted: expect.any(Function),
  });
  insertTracks.mock.calls[0][0].onInserted?.();
  expect(detail.state.songItem).toBeNull();
  const longPress = prepare(new LongPress({}));
  longPress.state = {...longPress.state, item: third, defaultType: true};
  longPress.onChangeType();
  expect(longPress.state.defaultType).toBe(true);
  longPress.openUrl('song');
  expect(openURL).not.toHaveBeenCalled();
});

test('同一歌曲菜单从播放器打开时保留评论返回位置，音源停用后提示错误', async () => {
  const source = ctx.use({
    inject: ['sources'],
    apply(plugin: Context) {
      plugin.sources.register({
        id: 'org.openrewind.netease',
        name: '网易云',
        catalog: {kind: 'netease', api: {} as NeteaseCatalog},
        trackActions: ['comment'],
        playlists: {list: async () => [], tracks: async () => [], add: async () => {}},
        async search() {
          return {tracks: []};
        },
        async resolve() {
          throw new Error('不播放');
        },
      });
    },
  });
  await source.await();
  const detail = prepare(new Detail({ctx}));
  const song = {id: 42, api: 'netEase' as const};
  const player = {openComments: jest.fn(), openTimer: jest.fn()};
  detail.getData({song, api: 'netEase', player});
  expect(detail.state.tools.map(({action}) => action)).toEqual(['queue', 'collect', 'comment']);
  const selected = jest.fn();
  const observer = subscribeModal('CollectModal', selected);
  detail.onCollect();
  observer.remove();
  expect(selected).toHaveBeenCalledWith({api: 'netEase', song});
  expect(detail.state.songItem).toBeNull();
  detail.getData({song, api: 'netEase', player});
  detail.onComment();
  expect(player.openComments).toHaveBeenCalledTimes(1);
  expect(detail.state.player).toBeUndefined();
  expect(navigate).not.toHaveBeenCalled();
  detail.getData({song, api: 'netEase'});
  detail.onComment();
  expect(navigate).toHaveBeenCalledWith('CommentPage', {song, api: 'netEase'});
  navigate.mockClear();
  detail.getData({song, api: 'netEase'});
  await source.dispose();
  detail.onComment();
  expect(toast).toHaveBeenLastCalledWith('网易云音源未启用');
  expect(navigate).not.toHaveBeenCalled();
});

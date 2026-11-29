// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {afterEach, beforeEach, expect, jest, test} from '@jest/globals';
import React from 'react';
import {Context} from '@openrewind/core';
import type {QQMusicCatalog, NeteaseCatalog} from '@openrewind/music';
import * as music from '../../host/music-services';
import {bindContext} from '../../host/shared/rewind-ui/runtime';
import type {TrackFields} from '../../host/shared/catalog-ui/services/track';
import type {PlaylistDocument} from '../../host/shared/rewind-ui/storage/models';

const Host = ({children}: {children?: React.ReactNode}) =>
  React.createElement('View', {}, children);
const toast = jest.fn();
const navigate = jest.fn();
const insertTracks = jest.fn<(options: {onInserted?(): void}) => void>();
const download = jest.fn();
const playMV = jest.fn();
const openURL = jest.fn<() => Promise<void>>().mockResolvedValue();
const savePlaylist = jest.fn<(value: PlaylistDocument) => Promise<void>>().mockResolvedValue();
const storedPlaylists = jest
  .fn<() => Promise<{netEase: {id: number}[]}>>()
  .mockResolvedValue({netEase: [{id: 10}]});
let document: PlaylistDocument = {playlists: []};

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
jest.unstable_mockModule('../../host/shared/rewind-ui/components/FadingEdge', () => ({
  default: Host,
}));
jest.unstable_mockModule('../../host/shared/rewind-ui/components/Scrolling', () => ({
  SpringScrollView: Host,
}));
jest.unstable_mockModule('../../host/playlists/rewind/CustomPlaylistHeader', () => ({
  default: Host,
}));
jest.unstable_mockModule('../../host/shared/catalog-ui/playlists/PlaylistChoice', () => ({
  default: Host,
}));
jest.unstable_mockModule('../../host/shared/rewind-ui/modals/ActionRow', () => ({
  default: Host,
}));
jest.unstable_mockModule('../../host/shared/rewind-ui/theme/constants', () => ({
  COLORS: {secondary: 'gray'},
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
jest.unstable_mockModule('../../host/shared/rewind-ui/storage/playlistFiles', () => ({
  default: {getPlaylist: async () => document, toPlaylist: savePlaylist},
}));
jest.unstable_mockModule('../../host/shared/catalog-ui/storage/users', () => ({
  default: {getUserPlayList: storedPlaylists, removeNetEasePlaylistCache: jest.fn()},
}));
jest.unstable_mockModule('../../host/shared/catalog-ui/services/index', async () => ({
  Netease: (await import('../../host/shared/catalog-ui/services/netease')).default,
  QQMusic: (await import('../../host/shared/catalog-ui/services/qqmusic')).default,
}));

const {default: Detail} = await import('../../host/rewind-player/modals/DetailModal');
const {default: Collect} = await import('../../host/rewind-player/modals/CollectModal');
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
  document = {playlists: [{id: 'local', title: '本地收藏', tracks: []}]};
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

test('第三方详情不提供平台入口，直接触发旧处理器也不会导航或下载，队列和本地收藏保留引用', async () => {
  const detail = prepare(new Detail({isRound: true, cloneThroughLinking: false}));
  detail.getData({song: third, api: 'netEase', playlistId: 42});
  expect(detail.state.tools.map((tool) => tool.action)).toEqual(['queue', 'collect']);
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
  const selected: unknown[] = [];
  const observer = subscribeModal('CollectModal', (value) => selected.push(value));
  detail.onCollect();
  observer.remove();
  expect(selected).toEqual([{api: 'test.apple', song: {...third, api: 'test.apple'}}]);
  insertTracks.mock.calls[0][0].onInserted?.();
  expect(detail.state.songItem).toBeNull();
  const collect = prepare(new Collect({}));
  collect.state = {...collect.state, api: 'qqMusic', songItem: third};
  await collect.loadPlaylists('qqMusic', [third]);
  expect(storedPlaylists).not.toHaveBeenCalled();
  expect(collect.state.locals).toHaveLength(1);
  await collect.onLocalCollect(0);
  expect(savePlaylist.mock.calls[0][0].playlists[0].tracks).toEqual([
    {...third, api: 'test.apple'},
  ]);
  const longPress = prepare(new LongPress({}));
  longPress.state = {...longPress.state, item: third, defaultType: true};
  longPress.onChangeType();
  expect(longPress.state.defaultType).toBe(true);
  longPress.openUrl('song');
  expect(openURL).not.toHaveBeenCalled();
});

test('音源停用后已打开的详情提示对应平台错误，收藏弹层仍提供本地歌单', async () => {
  const source = ctx.use({
    inject: ['sources'],
    apply(plugin: Context) {
      plugin.sources.register({
        id: 'org.openrewind.netease',
        name: '网易云',
        catalog: {kind: 'netease', api: {} as NeteaseCatalog},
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
  const detail = prepare(new Detail({isRound: true, cloneThroughLinking: false}));
  detail.getData({song: {id: 42, api: 'netEase'}, api: 'netEase'});
  await source.dispose();
  detail.onComment();
  expect(toast).toHaveBeenLastCalledWith('网易云音源未启用');
  expect(navigate).not.toHaveBeenCalled();
  const collect = prepare(new Collect({}));
  await collect.loadPlaylists('netEase', [{id: 42}]);
  expect(collect.state.locals).toHaveLength(1);
  expect(collect.state.playlist).toEqual([]);
  expect(toast).toHaveBeenLastCalledWith('读取歌单失败：网易云音源未启用');
});

test('QQ收藏从音源获取当前音乐会话，批处理中切换账号会中止并保留弹层', async () => {
  let musicKey = 'first';
  const like = jest.fn<QQMusicCatalog['like']>().mockImplementation(async () => {
    musicKey = 'second';
    return {code: 0};
  });
  const api: Partial<QQMusicCatalog> = {
    withSignal: () => api as QQMusicCatalog,
    getSession: async () => ({
      musicId: '2',
      musicKey,
      cookies: 'owned-session',
      token: 123,
      loginType: 2,
    }),
    like,
  };
  await ctx
    .use({
      inject: ['sources'],
      apply(plugin: Context) {
        plugin.sources.register({
          id: 'org.openrewind.qqmusic',
          name: 'QQ音乐',
          catalog: {kind: 'qqmusic', api: api as QQMusicCatalog},
          async search() {
            return {tracks: []};
          },
          async resolve() {
            throw new Error('不播放');
          },
        });
      },
    })
    .await();
  const collect = prepare(new Collect({}));
  collect.state = {
    ...collect.state,
    api: 'qqMusic',
    data: [{mid: 'one'}, {mid: 'two'}],
    mainModalShow: true,
  };
  await collect.onCollect({title: '喜欢'});
  expect(like).toHaveBeenCalledTimes(1);
  expect(like).toHaveBeenCalledWith({songmid: 'one', qq: '2', cookies: 'owned-session'});
  expect(collect.state.mainModalShow).toBe(true);
  expect(toast).toHaveBeenLastCalledWith('收藏失败（已完成 1/2）：QQ 音乐账号已切换，请重新收藏');
});

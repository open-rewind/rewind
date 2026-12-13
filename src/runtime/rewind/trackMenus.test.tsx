// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {afterEach, beforeEach, expect, jest, test} from '@jest/globals';
import React from 'react';
import {Context} from '@openrewind/core';
import type {NeteaseCatalog, QQMusicCatalog} from '@openrewind/music';
import * as music from '../../host/music-services';
import * as ui from '../../host/ui';
import {bindContext} from '../../host/shared/rewind-ui/runtime';
import type {TrackFields} from '../../host/shared/catalog-ui/services/track';

const Host = ({children}: {children?: React.ReactNode}) =>
  React.createElement('View', {}, children);
const toast = jest.fn();
const navigate = jest.fn();
const insertTracks = jest.fn<(options: {onInserted?(): void}) => void>();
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
  useColorScheme: () => 'light',
  StyleSheet: {create: <T,>(value: T) => value, hairlineWidth: 1},
  Alert: {alert: jest.fn()},
  Share: {share: jest.fn()},
  Linking: {openURL},
}));
jest.unstable_mockModule('react-native-safe-area-context', () => ({SafeAreaView: Host}));
jest.unstable_mockModule('@openrewind/core/ui', () => ({FloatingSheet: Host, PressScale: Host}));
jest.unstable_mockModule('../../host/rewind-library/FavoriteControl', () => ({
  FavoriteLocations: Host,
}));
jest.unstable_mockModule('../../host/rewind-player/modals/SourceSwitchSheet', () => ({
  default: Host,
}));
jest.unstable_mockModule('../../host/rewind-player/modals/ShareLyricsSheet', () => ({
  default: Host,
}));
jest.unstable_mockModule('@react-native-clipboard/clipboard', () => ({
  default: {setString: jest.fn()},
}));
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
jest.unstable_mockModule('../../host/rewind-library/LibraryTrackActions', () => ({default: Host}));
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

test('分享歌词复用当前行，长按保留指定行，已知无歌词时隐藏操作', () => {
  const rows = [
    {txt: '甲', total: 0},
    {txt: '乙', total: 4},
  ];
  const readLyrics = jest.fn(() => ({rows, seconds: 5}));
  const detail = prepare(new Detail({ctx, readLyrics}));
  const song = {id: 42, name: '歌曲'};
  detail.getData({song, api: 'netEase'});
  expect(detail.state.tools.map((tool) => tool.title)).toContain('分享歌词');
  detail.onListItem('lyric');
  expect(detail.state.share).toMatchObject({
    track: {ref: {sourceId: 'org.openrewind.netease', trackId: '42'}},
    rows,
    seconds: 5,
  });
  detail.onClose();
  expect(detail.state.share).toBeUndefined();
  detail.getData({song, api: 'netEase', shareLyricIndex: 0});
  expect(detail.state.share).toMatchObject({index: 0, rows});
  readLyrics.mockReturnValue({rows: [], seconds: 0});
  detail.getData({song, api: 'netEase'});
  expect(detail.state.tools.map((tool) => tool.action)).not.toContain('lyric');
});

test('设备曲目从菜单按歌手与专辑的独立媒体 ID 打开，缺少身份时隐藏对应操作', async () => {
  await ctx.use(ui).await();
  const sourceId = 'org.openrewind.local';
  await ctx
    .use({
      inject: ['ui', 'sources'],
      apply(owner: Context) {
        owner.ui.registerPage({
          id: 'source-entity',
          title: '歌曲',
          location: 'hidden',
          component: () => null,
        });
        owner.sources.register({
          id: sourceId,
          name: '本地音乐',
          entityTracks: async () => [],
          trackActions: ['artist', 'album'],
          search: async () => ({tracks: []}),
          resolve: async () => ({kind: 'media.uri', payload: null}),
        });
      },
    })
    .await();
  const song = {
    sourceRef: {sourceId, trackId: '22'},
    artists: [{id: '4356072141892125364', name: '同名'}],
    albumId: '8547201190000444321',
    album: '同名',
  };
  const detail = prepare(new Detail({ctx, readLyrics: () => undefined}));
  for (const kind of ['artist', 'album'] as const) {
    detail.getData({song, api: 'local'});
    expect(detail.state.tools.find(({action}) => action === kind)?.value).toBe('同名');
    detail.onListItem(kind);
    expect(ctx.ui.stack().at(-1)).toMatchObject({
      page: {id: 'source-entity'},
      params: {
        kind,
        id: kind === 'artist' ? song.artists[0].id : song.albumId,
        title: '同名',
        sourceId,
      },
    });
  }
  detail.getData({song: {...song, artists: [{name: '同名'}], albumId: undefined}, api: 'local'});
  expect(
    detail
      .renderTools(
        detail.state.tools.filter(({action}) => action === 'artist' || action === 'album'),
      )
      .filter(Boolean),
  ).toEqual([]);
  expect(navigate).not.toHaveBeenCalled();
});

test('回听歌单中的 QQ 曲目保留旧专辑标识，可从歌曲菜单打开专辑', () => {
  const sourceId = 'org.openrewind.qqmusic';
  ctx.sources.register({
    id: sourceId,
    name: 'QQ 音乐',
    catalog: {kind: 'qqmusic', api: {} as QQMusicCatalog},
    trackActions: ['album'],
    search: async () => ({tracks: []}),
    resolve: async () => ({kind: 'media.uri', payload: null}),
  });
  const song = {sourceRef: {sourceId, trackId: 'track'}, album: 'YOUNG', albummid: 'album-mid'};
  const detail = prepare(new Detail({ctx, readLyrics: () => undefined}));
  detail.getData({song, api: 'local'});
  detail.onAlbum();
  expect(navigate).toHaveBeenCalledWith('AlbumPage', {
    sourceId: 'org.openrewind.qqmusic',
    id: 'album-mid',
    title: 'YOUNG',
  });
});

test('第三方曲目进入队列时保留来源引用，未声明的平台操作无法执行', async () => {
  const detail = prepare(new Detail({ctx, readLyrics: () => undefined}));
  detail.getData({song: third, api: 'netEase', removeFromPlaylist: async () => {}});
  expect(detail.state.tools.map((tool) => tool.action)).toEqual(['queue']);
  expect(detail.state.mvid).toBeNull();
  expect(detail.state.removeFromPlaylist).toBeUndefined();
  detail.onComment();
  detail.onAlbum();
  detail.onSingleArtist({mid: 'artist', name: '歌手'});
  detail.onMV();
  expect(navigate).not.toHaveBeenCalled();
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
        comments: {list: async () => ({items: [], total: 0})},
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
  const detail = prepare(new Detail({ctx, readLyrics: () => undefined}));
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
  expect(navigate).toHaveBeenCalledWith('CommentPage', {
    track: expect.objectContaining({ref: {sourceId: 'org.openrewind.netease', trackId: '42'}}),
  });
  navigate.mockClear();
  detail.getData({song, api: 'netEase'});
  await source.dispose();
  detail.onComment();
  expect(toast).toHaveBeenLastCalledWith('当前音源未提供评论');
  expect(navigate).not.toHaveBeenCalled();
});

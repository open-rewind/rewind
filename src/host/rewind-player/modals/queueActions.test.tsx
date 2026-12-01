import {jest} from '@jest/globals';
import React from 'react';
import renderer, {act} from 'react-test-renderer';
import type {TrackFields} from '../../shared/catalog-ui/services/track';
import type {PlaylistDocument} from '../../shared/rewind-ui/storage/models';
import type {PlayTracks} from '../../shared/rewind-ui/player/commands';
import {collectTracks} from '../../shared/rewind-ui/modals/commands';
import {Context} from '@openrewind/core';
import type {NeteaseCatalog, QQMusicCatalog} from '@openrewind/music';
import * as music from '../../music-services';
import {bindContext} from '../../shared/rewind-ui/runtime';
import {createRequestScope, type RequestScope} from '../../shared/requests';
Object.assign(globalThis, {IS_REACT_ACT_ENVIRONMENT: true});
const Host = ({children}: {children?: React.ReactNode}) =>
  React.createElement('View', {}, children);
const List = (props: object) => React.createElement('List', props);
const play = jest.fn<(options: PlayTracks) => void>();
const moveUpcoming = jest.fn();
const toast = jest.fn();
const collect = jest.fn<() => Promise<{code: number}>>(async () => ({code: 500}));
const qqLike = jest.fn<() => Promise<{code: number}>>(async () => ({code: 0}));
const savePlaylist = jest.fn<(value: unknown) => Promise<void>>(async () => {});
let document: PlaylistDocument = {playlists: []};
const tracks: TrackFields[] = [
  {id: 1, name: '同名', queueEntryId: '1'},
  {id: 2, name: '同名', queueEntryId: '2'},
  {id: 3, name: '其它', queueEntryId: '3'},
];
jest.unstable_mockModule('react-native', () => ({
  View: Host,
  Modal: Host,
  Image: Host,
  TouchableWithoutFeedback: Host,
  TouchableOpacity: Host,
  Pressable: Host,
  KeyboardAvoidingView: Host,
  Keyboard: {dismiss() {}},
  Animated: {
    Value: class {
      stopAnimation() {}
      setValue() {}
      interpolate() {
        return 0;
      }
    },
    View: Host,
    timing: () => ({
      start: (done: (result: {finished: boolean}) => void) => done({finished: true}),
    }),
  },
  LayoutAnimation: {configureNext() {}, Presets: {easeInEaseOut: {}}},
  StyleSheet: {create: <T,>(value: T) => value},
}));
jest.unstable_mockModule('../../shared/rewind-ui/components/Text', () => ({default: Host}));
jest.unstable_mockModule('../../shared/rewind-ui/components/Artwork', () => ({default: Host}));
jest.unstable_mockModule('../../shared/rewind-ui/components/FadingEdge', () => ({default: Host}));
jest.unstable_mockModule('../../shared/rewind-ui/components/index', () => ({
  Background: Host,
  Icon: Host,
  Input: Host,
  Selectable: Host,
  Spinkit: Host,
  EmptyFooter: Host,
  TouchableBorderless: Host,
}));
jest.unstable_mockModule('../../shared/rewind-ui/components/Scrolling', () => ({
  LargeList: List,
  SpringScrollView: Host,
}));
jest.unstable_mockModule('../../shared/rewind-ui/features/tracks/SongRow', () => ({default: Host}));
jest.unstable_mockModule('../../playlists/rewind/CustomPlaylistHeader', () => ({
  default: Host,
}));
jest.unstable_mockModule('../../shared/catalog-ui/playlists/PlaylistChoice', () => ({
  default: Host,
}));
jest.unstable_mockModule('../../shared/rewind-ui/theme/constants', () => ({
  ITEM_HEIGHT: 70,
  palette: {surface: '#222', elevated: '#333', accent: '#ddd', text: '#fff', secondaryText: '#aaa'},
}));
jest.unstable_mockModule('../../shared/rewind-ui/locales/index', () => ({default: {}}));
jest.unstable_mockModule('../../shared/rewind-ui/native/toast', () => ({toast}));
jest.unstable_mockModule('../../shared/catalog-ui/services/index', () => ({
  Netease: {playlist_tracks: collect},
  QQMusic: {like: qqLike},
}));
jest.unstable_mockModule('../../shared/rewind-ui/storage/playlistFiles', () => ({
  default: {getPlaylist: async () => document, prepend: savePlaylist},
}));
jest.unstable_mockModule('../../shared/catalog-ui/storage/users', () => ({
  default: {
    getUserPlayList: async () => ({}),
    getUserInfo: async () => ({qqMusic: {userId: 2, cookies: 'session=test'}}),
  },
}));
jest.unstable_mockModule('../../shared/rewind-ui/utils/index', () => ({
  usable: (value: unknown) => value != null,
  filterHelper: {
    quickSearch: (items: TrackFields[], query: string) => filterHelper.quickSearch(items, query),
  },
  random: {getInt: (min: number, max: number) => Math.floor(0.99 * (max - min)) + min},
}));
jest.unstable_mockModule('../../shared/rewind-ui/player/commands', () => ({
  playTracks: play,
  clearQueue() {},
  insertTracks() {},
  removeFromPlaybackQueue() {},
  moveUpcoming,
}));
const {default: NowPlaying} = await import('./NowPlayingModal');
const {default: filterHelper} = await import('../../shared/rewind-ui/utils/filterHelper');
const {default: ChangePlaylist} = await import('./ChangePlaylistModal');
const {default: Collect} = await import('./CollectModal');
let ctx: Context;
let unbind: () => void;
beforeEach(async () => {
  document = {playlists: []};
  savePlaylist.mockClear();
  qqLike.mockReset().mockResolvedValue({code: 0});
  toast.mockClear();
  ctx = new Context();
  await ctx.use(music).await();
  unbind = bindContext(ctx);
  await ctx
    .use({
      inject: ['sources'],
      apply(owner: Context) {
        const qqCatalog = (scope: RequestScope): QQMusicCatalog =>
          scope.guard({
            withSignal: (signal: AbortSignal) => qqCatalog(scope.withSignal(signal)),
            getSession: async () => ({
              musicId: '2',
              musicKey: 'key',
              cookies: 'session=test',
              token: 1,
              loginType: 2,
            }),
            like: qqLike,
          }) as unknown as QQMusicCatalog;
        owner.sources.register({
          id: 'org.openrewind.netease',
          name: 'Netease',
          catalog: {kind: 'netease', api: {playlist_tracks: collect} as unknown as NeteaseCatalog},
          search: async () => ({tracks: []}),
          resolve: async () => {
            throw new Error('此回归不播放');
          },
        });
        owner.sources.register({
          id: 'org.openrewind.qqmusic',
          name: 'QQ',
          catalog: {
            kind: 'qqmusic',
            api: qqCatalog(createRequestScope(owner)),
          },
          search: async () => ({tracks: []}),
          resolve: async () => {
            throw new Error('此回归不播放');
          },
        });
      },
    })
    .await();
});
afterEach(async () => {
  unbind();
  await ctx.fiber.dispose();
});

test('队列筛选使用当前输入，按歌曲身份播放同名歌曲，空筛选不回退到原队列', async () => {
  let tree!: renderer.ReactTestRenderer;
  const close = jest.fn();
  await act(async () => {
    tree = renderer.create(
      <NowPlaying
        data={tracks}
        api="netEase"
        index={0}
        songItem={tracks[0]}
        show
        order={['2', '1', '3']}
        playMode="random"
        setDisplayNowPlaying={close}
      />,
    );
  });
  const modal = tree.root.findByType(NowPlaying).instance as InstanceType<typeof NowPlaying>;
  expect(tree.root.findByType(List).props.data).toEqual([{items: [tracks[2], tracks[1]]}]);
  await act(async () => modal.onMode('deleting'));
  expect(modal.getSongRowExtra(tracks[0], 0).deleteBtn).toBeUndefined();
  expect(modal.getSongRowExtra(tracks[1], 1).deleteBtn).toEqual(expect.any(Function));
  await act(async () => modal.onMode('filtering'));
  await act(async () => modal.onChangeText('同名'));
  expect(modal.state.filterList.map((track) => track.id)).toEqual([1, 2]);
  await act(async () => modal.onChangeText('tongming'));
  expect(modal.state.filterList.map((track) => track.id)).toEqual([1, 2]);
  expect(tracks.every((track) => !('_searchable' in track))).toBe(true);
  modal.playFiltedMusic(modal.state.filterList[1], 'netEase');
  expect(play).toHaveBeenLastCalledWith(expect.objectContaining({song: tracks[1], index: 1}));
  await act(async () => modal.onChangeText('没有结果'));
  expect(modal.state.filterList).toEqual([]);
  expect(tree.root.findByType(List).props.data).toEqual([{items: []}]);
  await act(async () =>
    tree.update(
      <NowPlaying
        data={[...tracks, {id: 4, name: '没有结果', queueEntryId: '4'}]}
        api="netEase"
        index={0}
        songItem={tracks[0]}
        show
        order={['2', '1', '3', '4']}
        playMode="random"
        setDisplayNowPlaying={close}
      />,
    ),
  );
  expect(modal.state.filterList.map((track) => track.id)).toEqual([4]);
  await act(async () => modal.onClose());
  expect(modal.state).toMatchObject({mode: 'normal', filterText: ''});
  expect(close).not.toHaveBeenCalled();
  await act(async () => modal.onClose());
  expect(close).toHaveBeenCalledWith(false);
  const upcoming = modal.upcomingTracks('1');
  await act(async () => modal.beginDrag('3', 100, 0, upcoming));
  await act(async () => {
    modal.updateDrag(160);
  });
  await act(async () => modal.onClose());
  expect(moveUpcoming).not.toHaveBeenCalled();
  await act(async () => modal.beginDrag('3', 100, 0, upcoming));
  await act(async () => modal.finishDrag(true, 160));
  expect(moveUpcoming).toHaveBeenCalledTimes(1);
  expect(moveUpcoming).toHaveBeenCalledWith('3', {toEntryId: '4'});
  await act(async () => tree.unmount());
});

test('单曲歌单随机切换索引为零，空歌单不发送无效播放指令', () => {
  const modal = new ChangePlaylist({songItem: null});
  modal.setState = (update) => {
    modal.state = {
      ...modal.state,
      ...(typeof update === 'function' ? update(modal.state, modal.props) : update),
    };
  };
  modal.emit({api: 'netEase', data: [tracks[0]]});
  expect(play).toHaveBeenLastCalledWith(expect.objectContaining({song: tracks[0], index: 0}));
  const count = play.mock.calls.length;
  expect(() => modal.emit({api: 'netEase', data: []})).toThrow('歌单为空');
  expect(play).toHaveBeenCalledTimes(count);
});
test('收藏重开不沿用旧歌曲，失败保留弹层且不报告成功', async () => {
  let tree!: renderer.ReactTestRenderer;
  await act(async () => {
    tree = renderer.create(<Collect />);
  });
  const modal = tree.root.findByType(Collect).instance as InstanceType<typeof Collect>;
  await act(async () => collectTracks({api: 'netEase', song: tracks[0]}));
  expect(modal.state.songItem).toEqual(tracks[0]);
  await act(async () => modal.onClosed());
  await act(async () => collectTracks({api: 'netEase', data: [tracks[1]]}));
  expect(modal.state.songItem).toBeNull();
  expect(modal.state.data).toEqual([tracks[1]]);
  await act(async () => modal.onCollect({id: 10}));
  expect(collect).toHaveBeenCalledWith({pid: 10, tracks: [2]});
  expect(modal.state.mainModalShow).toBe(true);
  expect(toast).toHaveBeenCalledWith(expect.stringContaining('收藏失败'));
  await act(async () => tree.unmount());
});
function createCollector() {
  const modal = new Collect({});
  modal.setState = (update) => {
    modal.state = {
      ...modal.state,
      ...(typeof update === 'function' ? update(modal.state, modal.props) : update),
    };
  };
  return modal;
}
test('批量收藏按指定歌单标识发送原始歌曲与逐曲来源', async () => {
  document = {
    playlists: [{id: 'selected', title: '目标', tracks: []}],
  };
  const songs = [
    {api: 'netEase' as const, id: 1, name: '网易', opaque: 7},
    {api: 'qqMusic' as const, mid: 'qq1', name: 'QQ'},
  ];
  const modal = createCollector();
  modal.state = {...modal.state, api: 'local', data: songs, mainModalShow: true};
  await modal.loadPlaylists('local', songs);
  document = {playlists: [{id: 'other', title: '新歌单', tracks: []}, ...document.playlists]};
  const selectedId = modal.state.locals[0].id;
  const failure = '已加入歌单，自动加入资料库失败：磁盘空间不足';
  savePlaylist.mockRejectedValueOnce(new Error(failure));
  await modal.onLocalCollect(selectedId);
  expect(toast).toHaveBeenLastCalledWith(failure);
  expect(modal.state.mainModalShow).toBe(true);
  await modal.onLocalCollect(selectedId);
  expect(savePlaylist).toHaveBeenCalledWith('selected', songs, 'local');
  expect(modal.state.mainModalShow).toBe(false);
});
test('QQ 批量收藏逐首传递当前会话，部分失败保留弹层并报告完成数量', async () => {
  const modal = createCollector();
  const data = [{mid: 'one'}, {songmid: 'two'}];
  modal.state = {...modal.state, api: 'qqMusic', data, mainModalShow: true};
  await modal.onCollect({title: '喜欢'});
  expect(qqLike.mock.calls).toEqual([
    [{songmid: 'one', qq: '2', cookies: 'session=test'}],
    [{songmid: 'two', qq: '2', cookies: 'session=test'}],
  ]);
  expect(modal.state.mainModalShow).toBe(false);
  qqLike.mockResolvedValueOnce({code: 0}).mockRejectedValueOnce(new Error('请求失败'));
  modal.state = {...modal.state, api: 'qqMusic', data, mainModalShow: true};
  await modal.onCollect({title: '我喜欢'});
  expect(modal.state.mainModalShow).toBe(true);
  expect(toast).toHaveBeenLastCalledWith('收藏失败（已完成 1/2）：请求失败');
});

import {jest} from '@jest/globals';
import React from 'react';
import renderer, {act} from 'react-test-renderer';
import type {TrackFields} from '../../shared/catalog-ui/services/track';
import type {PlayTracks} from '../../shared/rewind-ui/player/commands';
import {collectTracks} from '../../shared/rewind-ui/modals/commands';
import {Context} from '@openrewind/core';
import type {PlaylistCollection, SourcePlaylists} from '@openrewind/music';
import * as music from '../../music-services';
import {bindContext} from '../../shared/rewind-ui/runtime';
Object.assign(globalThis, {IS_REACT_ACT_ENVIRONMENT: true});
const Host = ({children}: {children?: React.ReactNode}) =>
  React.createElement('View', {}, children);
const List = (props: object) => React.createElement('List', props);
const play = jest.fn<(options: PlayTracks) => void>();
const moveUpcoming = jest.fn();
const toast = jest.fn();
const add = jest.fn<NonNullable<SourcePlaylists['add']>>();
const create = jest.fn<NonNullable<SourcePlaylists['create']>>();
const target = {id: 'list', title: '我的歌单', writable: true};
const tracks: TrackFields[] = [
  {id: 1, name: '同名', queueEntryId: '1'},
  {id: 2, name: '同名', queueEntryId: '2'},
  {id: 3, name: '其它', queueEntryId: '3'},
];
jest.unstable_mockModule('react-native', () => ({
  SectionList: List,
  View: Host,
  FlatList: List,
  Text: Host,
  ActivityIndicator: Host,
  Modal: Host,
  Image: Host,
  TouchableWithoutFeedback: Host,
  TouchableOpacity: Host,
  Pressable: Host,
  KeyboardAvoidingView: Host,
  Keyboard: {dismiss() {}},
  useColorScheme: () => 'light',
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
jest.unstable_mockModule('./QueueDrag', () => ({default: Host}));
jest.unstable_mockModule('react-native-safe-area-context', () => ({SafeAreaView: Host}));
jest.unstable_mockModule('../../playlists/rewind/CreatePlaylist', () => ({default: Host}));
jest.unstable_mockModule('@openrewind/core/ui', () => ({FloatingSheet: Host}));
jest.unstable_mockModule('../../playlists/rewind/PlaylistModal', () => ({default: Host}));
jest.unstable_mockModule('../../shared/rewind-ui/components/EmptyState', () => ({default: Host}));
jest.unstable_mockModule('../../shared/rewind-ui/components/Icon', () => ({default: Host}));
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
const {default: Collect, CollectModal} = await import('./CollectModal');
let ctx: Context;
let unbind: () => void;
beforeEach(async () => {
  add.mockReset().mockResolvedValue();
  create.mockReset().mockResolvedValue({id: 'new', title: '新歌单', writable: true});
  toast.mockClear();
  ctx = new Context();
  await ctx.use(music).await();
  unbind = bindContext(ctx);
  await ctx
    .use({
      inject: ['sources'],
      apply(owner: Context) {
        owner.sources.register({
          id: 'org.openrewind.netease',
          name: 'Netease',
          playlists: {
            list: async () => [target, {id: 'shared', title: '收藏的歌单'}],
            tracks: async () => [],
            create,
            add,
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
        shuffle
        repeat="all"
        setDisplayNowPlaying={close}
      />,
    );
  });
  const modal = tree.root.findByType(NowPlaying).instance as InstanceType<typeof NowPlaying>;
  expect(tree.root.findByType(List).props.sections).toEqual([
    {key: 'context', data: [tracks[2], tracks[1]]},
  ]);
  await act(async () => modal.onMode('deleting'));
  expect(modal.getSongRowExtra(tracks[0], 0).deleteBtn).toBeUndefined();
  expect(modal.getSongRowExtra(tracks[1], 1).deleteBtn).toEqual(expect.any(Function));
  let row!: renderer.ReactTestRenderer;
  await act(async () => {
    row = renderer.create(modal.renderItem(tracks[1], 1, [tracks[2], tracks[1]], false));
  });
  const actions = row.root.findAllByProps({accessibilityRole: 'button'});
  expect(actions.map(({props}) => props.accessibilityLabel)).toEqual([
    '上移 同名',
    '下移 同名',
    '移出队列 同名',
  ]);
  expect(actions[1].props.disabled).toBe(true);
  expect(JSON.stringify(row.toJSON()).match(/同名/g)).toHaveLength(1);
  await act(async () => row.unmount());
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
  expect(tree.root.findByType(List).props.sections).toEqual([]);
  await act(async () =>
    tree.update(
      <NowPlaying
        data={[...tracks, {id: 4, name: '没有结果', queueEntryId: '4'}]}
        api="netEase"
        index={0}
        songItem={tracks[0]}
        show
        order={['2', '1', '3', '4']}
        shuffle
        repeat="all"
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
test('平台歌单只显示同源可写项，创建后加歌失败可重试', async () => {
  let tree!: renderer.ReactTestRenderer;
  await act(async () => {
    tree = renderer.create(<Collect />);
  });
  const modal = tree.root.findByType(CollectModal).instance as InstanceType<typeof CollectModal>;
  await act(async () => collectTracks({api: 'netEase', song: tracks[0]}));
  expect(modal.state.items).toEqual([target]);
  await act(async () => modal.close());
  await act(async () => collectTracks({api: 'netEase', data: [tracks[1]]}));
  add.mockRejectedValueOnce(new Error('无法加入'));
  await act(async () => modal.create('org.openrewind.netease', '新歌单'));
  expect(modal.state.error).toBe('无法加入');
  expect(modal.state.create).toBe(false);
  const created = modal.state.items[0];
  await act(async () => modal.add(created));
  expect(add).toHaveBeenLastCalledWith(
    'new',
    [{sourceId: 'org.openrewind.netease', trackId: '2'}],
    {signal: expect.anything()},
  );
  expect(create).toHaveBeenCalledTimes(1);
  expect(modal.state.selection).toBeUndefined();
  await act(async () =>
    collectTracks({
      api: 'netEase',
      data: [
        tracks[0],
        {...tracks[1], sourceRef: {sourceId: 'org.openrewind.local', trackId: '2'}},
      ],
    }),
  );
  expect(modal.state.selection).toBeUndefined();
  expect(toast).toHaveBeenCalledWith('没有可加入这些歌曲的歌单来源');
  await act(async () => tree.unmount());
});

test('本地音源未启用时仍能写回听歌单，切换平台取消旧请求，多源保存保留引用', async () => {
  const id = 'org.openrewind.local';
  const saved = {id: 'device', title: '混合', tracks: []};
  const save = jest.fn<PlaylistCollection['add']>().mockResolvedValue();
  ctx.provide('playlists', {
    snapshot: () => [saved],
    subscribe: () => () => {},
    create: async () => saved,
    remove: async () => {},
    replace: async () => {},
    add: save,
    removeTrack: async () => {},
    canPlay: () => false,
    play: async () => {},
  });
  let tree!: renderer.ReactTestRenderer;
  await act(async () => {
    tree = renderer.create(<Collect />);
  });
  const modal = tree.root.findByType(CollectModal).instance as InstanceType<typeof CollectModal>;
  await act(async () => collectTracks({api: 'netEase', song: tracks[0]}));
  const current = modal.state.selection!;
  expect(current.target.id).toBe(id);
  expect(modal.state.items[0].title).toBe('混合');
  const online = modal.destinations(current.tracks).find((target) => target.id !== id)!;
  await act(async () => modal.select(online, current.tracks));
  expect(current.request.signal.aborted).toBe(true);
  await act(async () =>
    collectTracks({
      tracks: [
        {
          title: '奥数题',
          artists: ['3Bangz'],
          ref: {sourceId: 'org.openrewind.netease', trackId: '1'},
        },
        {
          title: 'YOUNG',
          artists: ['蔡徐坤'],
          ref: {sourceId: 'org.openrewind.qqmusic', trackId: '1'},
        },
      ],
    }),
  );
  const mixed = modal.state.selection!;
  expect(modal.destinations(mixed.tracks).map((target) => target.id)).toEqual([id]);
  await act(async () => modal.add(modal.state.items[0]));
  expect(save).toHaveBeenCalledWith(saved.id, mixed.tracks, 'start');
  expect(mixed.tracks.map(({ref}) => ref)).toEqual([
    {sourceId: 'org.openrewind.netease', trackId: '1'},
    {sourceId: 'org.openrewind.qqmusic', trackId: '1'},
  ]);
  expect(add).not.toHaveBeenCalled();
  await act(async () => tree.unmount());
});

test('账号身份一变即关闭原账号歌单选择，中止未完成的创建并跳过加歌', async () => {
  let userId = '41';
  const listeners = new Set<() => void>();
  const id = 'org.openrewind.netease';
  ctx.catalogAccounts.register({
    id,
    page: 'login',
    snapshot: () => ({loginProfile: {userId}}),
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  });
  let finish!: () => void;
  create.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = () => resolve(target);
      }),
  );
  let tree!: renderer.ReactTestRenderer;
  await act(async () => {
    tree = renderer.create(<Collect />);
  });
  try {
    const modal = tree.root.findByType(CollectModal).instance as InstanceType<typeof CollectModal>;
    await act(async () => collectTracks({api: 'netEase', song: tracks[0]}));
    expect(modal.state.items).toEqual([target]);
    let completed!: Promise<void>;
    await act(async () => {
      completed = modal.create(id, '练习');
    });
    const signal = create.mock.lastCall![1].signal;
    await act(async () => {
      userId = '42';
      for (const update of listeners) update();
    });
    expect(signal.aborted).toBe(true);
    expect(modal.state.selection).toBeUndefined();
    finish();
    await expect(completed).rejects.toThrow();
    expect(add).not.toHaveBeenCalled();
  } finally {
    await act(async () => tree.unmount());
  }
});

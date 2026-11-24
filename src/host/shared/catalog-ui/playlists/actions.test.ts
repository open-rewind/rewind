import {jest} from '@jest/globals';
import type {PlaylistActionContext} from './actions';
import type Netease from '../services/netease/index';
import type {PlayTracks} from '../../rewind-ui/player/commands';
import type {QQMusicCatalog} from '@openrewind/music';

const heartMode = jest.fn<typeof Netease.heart_mode>();
const playTracks = jest.fn<(selection: PlayTracks) => void>();
const toast = jest.fn();
const getSession = jest.fn<QQMusicCatalog['getSession']>();
const dislike =
  jest.fn<
    (
      ...args: Parameters<QQMusicCatalog['dislike']>
    ) => NonNullable<ReturnType<QQMusicCatalog['dislike']>>
  >();
jest.unstable_mockModule('../services/index', () => ({
  Netease: {heart_mode: heartMode},
  QQMusic: {getSession, dislike},
}));
jest.unstable_mockModule('../../rewind-ui/player/commands', () => ({
  playTracks,
  insertTracks: jest.fn(),
}));
jest.unstable_mockModule('../../rewind-ui/native/toast', () => ({toast}));
jest.unstable_mockModule('../../rewind-ui/modals/commands', () => ({
  showTrackDetails: jest.fn(),
  savePicture: jest.fn(),
}));
jest.unstable_mockModule('../../rewind-ui/player/videoActions', () => ({default: {}}));
jest.unstable_mockModule('../storage/users', () => ({default: {}}));
jest.unstable_mockModule('../../rewind-ui/utils/index', () => ({random: {getInt: () => 0}}));
jest.unstable_mockModule('../../rewind-ui/locales/index', () => ({
  default: {NETEASE_NOT_LOGIN: '未登入网易云！', ERROR: '出错了'},
}));
const {default: actions} = await import('./actions');

const page: PlaylistActionContext = {
  state: {
    heartMode: true,
    playlistId: 42,
    api: 'netEase',
    playlist: [{id: 1}],
    oriList: [{id: 1}],
    searching: false,
    showRestore: false,
  },
  collectPlaylistOrder() {},
};
beforeEach(() => {
  heartMode.mockReset();
  playTracks.mockClear();
  toast.mockClear();
  getSession.mockReset().mockResolvedValue({
    musicId: '2',
    musicKey: 'key',
    token: 123,
    loginType: 2,
    cookies: 'owned-session',
  });
  dislike.mockReset().mockResolvedValue({code: 0});
});

test('心动响应保留歌曲字段并提交整份播放队列', async () => {
  const songs = [
    {id: 2, name: '推荐一', fee: 0},
    {id: 3, name: '推荐二', mv: 123},
  ];
  heartMode.mockResolvedValue({
    code: 200,
    data: songs.map((songInfo) => ({id: songInfo.id, songInfo})),
  });
  await actions.onHeartMode(page);
  expect(heartMode).toHaveBeenCalledWith({songId: 1, playlistId: 42});
  expect(playTracks).toHaveBeenCalledWith({
    song: songs[0],
    tracks: songs,
    index: 0,
    api: 'netEase',
  });
  expect(toast).not.toHaveBeenCalled();
});

test.each([
  [{code: 301}, '未登入网易云！'],
  [{code: 500, message: '服务暂不可用'}, '服务暂不可用'],
  [{code: 403, msg: '暂无权限'}, '暂无权限'],
  [{code: 200, data: []}, '心动模式暂无可播放歌曲'],
  [{code: 200}, '心动模式暂无可播放歌曲'],
])('心动请求未取得歌曲时提示原因并保留原队列 %j', async (response, message) => {
  heartMode.mockResolvedValue(response);
  await actions.onHeartMode(page);
  expect(toast).toHaveBeenCalledWith(message);
  expect(playTracks).not.toHaveBeenCalled();
});

test('心动请求异常转为页面错误反馈', async () => {
  heartMode.mockRejectedValue(new Error('服务响应格式无效'));
  await actions.onHeartMode(page);
  expect(toast).toHaveBeenCalledWith('服务响应格式无效');
  expect(playTracks).not.toHaveBeenCalled();
});

test('离开歌单后的心动结果和失败不再提交队列或提示', async () => {
  heartMode.mockResolvedValue({code: 200, data: [{id: 2, songInfo: {id: 2}}]});
  await actions.onHeartMode(page, () => false);
  heartMode.mockRejectedValue(new Error('已离开'));
  await actions.onHeartMode(page, () => false);
  expect(playTracks).not.toHaveBeenCalled();
  expect(toast).not.toHaveBeenCalled();
});
test('第三方曲目不会进入网易心动模式，展示字段仍保持完整', async () => {
  const song = {
    sourceRef: {sourceId: 'test.apple', trackId: 'opaque'},
    api: 'netEase',
    id: 1,
    name: '第三方',
    singer: [{name: '歌手'}],
    album: '专辑',
    mv: 42,
  };
  await actions.onHeartMode({...page, state: {...page.state, playlist: [song]}});
  expect(heartMode).not.toHaveBeenCalled();
  expect(playTracks).not.toHaveBeenCalled();
  expect(toast).toHaveBeenLastCalledWith('该音源不支持网易云心动模式');
  expect(actions.formatItemData(song, 'netEase')).toEqual({
    song: '第三方',
    artist: [{name: '歌手'}],
    album: '专辑',
  });
});
test('QQ删歌从音源会话读取授权，停用音源错误不会被改写成未登录', async () => {
  await actions.deleteFromQQMusic(42, 10);
  expect(dislike).toHaveBeenCalledWith({id: 42, dirid: 10, qq: '2', cookies: 'owned-session'});
  getSession.mockRejectedValue(new Error('QQ 音乐音源未启用'));
  await expect(actions.deleteFromQQMusic(42, 10)).rejects.toThrow('QQ 音乐音源未启用');
  expect(dislike).toHaveBeenCalledTimes(1);
});

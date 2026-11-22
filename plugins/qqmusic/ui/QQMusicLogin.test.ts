import {jest} from '@jest/globals';
import type {Accounts, QQProfile} from '../../shared/rewind-ui/storage/models';
import type QQMusicService from '../../shared/catalog-ui/services/qqmusic';
const session = {musicKey: 'key', musicId: '123', cookies: 'session=current'};
const accept = jest.fn<(cookies?: string) => Promise<typeof session>>();
const profile =
  jest.fn<
    (
      ...args: Parameters<typeof QQMusicService.profile>
    ) => NonNullable<ReturnType<typeof QQMusicService.profile>>
  >();
const account = jest.fn<() => Promise<Accounts | null>>();
const save = jest.fn<(info: QQProfile, api: string) => Promise<void>>();
const emit = jest.fn();
const notice = jest.fn();
jest.unstable_mockModule('../../shared/catalog-ui/services/index', () => ({
  QQMusic: {profile, disslist: async () => [{songlist: []}]},
}));
jest.unstable_mockModule('../../shared/catalog-ui/services/qqmusic/session', () => ({
  getWebSession: async () => session,
  getSession: async () => session,
  acceptWebSession: accept,
  parseSession: jest.fn(),
}));
jest.unstable_mockModule('../../shared/catalog-ui/storage/users', () => ({
  default: {
    getUserInfo: account,
    saveUserStorage: save,
    saveUserPlayList: async () => {},
    saveUserLikeList: async () => {},
  },
}));
jest.unstable_mockModule('../../shared/rewind-ui/events/index', () => ({emitter: {emit}}));
jest.unstable_mockModule('../../shared/rewind-ui/native/toast', () => ({toast: notice}));
jest.unstable_mockModule('../../shared/rewind-ui/components/index', () => ({}));
jest.unstable_mockModule('../../shared/rewind-ui/components/Scrolling', () => ({}));
jest.unstable_mockModule('../../shared/rewind-ui/locales/index', () => ({
  default: {PLAYLIST_FETCH_FAILED: '歌单获取失败'},
}));
jest.unstable_mockModule('react-native', () => ({}));
jest.unstable_mockModule('../../shared/rewind-ui/features/account/LoginView', () => ({
  default: undefined,
}));
jest.unstable_mockModule('react-native-webview', () => ({WebView: undefined}));
const {default: QQMusicLogin} = await import('./QQMusicLogin');
function page() {
  const view = new QQMusicLogin({} as ConstructorParameters<typeof QQMusicLogin>[0]);
  view.active = true;
  view.setState = (update) => {
    view.state = {
      ...view.state,
      ...(typeof update === 'function' ? update(view.state, view.props) : update),
    };
  };
  return view;
}
beforeEach(() => {
  jest.clearAllMocks();
  accept.mockResolvedValue(session);
  profile.mockResolvedValue({
    creator: {uin: '123', headpic: 'https://avatar.example/123', nick: '昵称'},
    mymusic: [{id: 1, title: '喜欢'}],
    mydiss: {list: []},
  });
});

test('授权先交给音源保存，再补全头像昵称，界面存储不含 Cookie', async () => {
  const view = page();
  await view.onQQMusicMessage({nickname: '', avatarUrl: '', cookies: ''});
  expect(accept).toHaveBeenCalledWith('session=current');
  expect(accept.mock.invocationCallOrder[0]).toBeLessThan(save.mock.invocationCallOrder[0]);
  expect(profile).toHaveBeenCalledWith('123');
  expect(save).toHaveBeenLastCalledWith(
    {
      uin: '123',
      headpic: 'https://avatar.example/123',
      nick: '昵称',
    },
    'qqMusic',
  );
  expect(view.state).toMatchObject({
    avatar: 'https://avatar.example/123',
    nickname: '昵称',
    showWebView: false,
  });
  expect(notice).not.toHaveBeenCalled();
});

test('打开缺失头像的账号时，用音源授权补全资料', async () => {
  account.mockResolvedValue({
    qqMusic: {userId: '123', avatarUrl: '', nickname: '123'},
  });
  const view = page();
  await view.loadInfo();
  expect(view.state).toMatchObject({avatar: 'https://avatar.example/123', nickname: '昵称'});
  expect(save).toHaveBeenLastCalledWith(
    {uin: '123', headpic: 'https://avatar.example/123', nick: '昵称'},
    'qqMusic',
  );
  expect(emit).toHaveBeenCalled();
});

test('完整账号读取本地资料，无需重新请求；资料请求失败保留已有授权并显示原因', async () => {
  account.mockResolvedValue({
    qqMusic: {
      userId: '123',
      avatarUrl: 'https://avatar',
      nickname: '昵称',
    },
  });
  await page().loadInfo();
  expect(profile).not.toHaveBeenCalled();
  profile.mockRejectedValue(new Error('资料请求失败'));
  const view = page();
  await view.onQQMusicMessage({nickname: '', avatarUrl: '', cookies: ''});
  expect(save).toHaveBeenCalledTimes(1);
  expect(save).toHaveBeenCalledWith({uin: '123', headpic: '', nick: '123'}, 'qqMusic');
  expect(notice).toHaveBeenCalledWith('资料请求失败');
});

test('刷新歌单使用已保存的本人会话，请求失败保留账号并结束加载', async () => {
  account.mockResolvedValue({qqMusic: {userId: '123'}});
  const view = page();
  await view.refreshAccount();
  expect(profile).toHaveBeenCalledWith('123');
  expect(save).toHaveBeenLastCalledWith(
    {uin: '123', headpic: 'https://avatar.example/123', nick: '昵称'},
    'qqMusic',
  );
  expect(view.state.loading).toBe(false);
  save.mockClear();
  profile.mockRejectedValue(new Error('刷新失败'));
  await view.refreshAccount();
  expect(save).not.toHaveBeenCalled();
  expect(notice).toHaveBeenCalledWith('刷新失败');
  expect(view.state.loading).toBe(false);
});

test('音源拒绝保存授权时，界面不发布已登录状态或缓存用户资料', async () => {
  accept.mockRejectedValue(new Error('会话保存失败'));
  const view = page();
  await view.onQQMusicMessage({nickname: '昵称', avatarUrl: '', cookies: ''});
  expect(save).not.toHaveBeenCalled();
  expect(profile).not.toHaveBeenCalled();
  expect(emit).not.toHaveBeenCalled();
  expect(view.state.authorized).toBe(false);
  expect(notice).toHaveBeenCalledWith('会话保存失败');
});

import {jest} from '@jest/globals';
import type {QQMusicCatalog} from '@openrewind/music';
import type {CatalogAccountState} from '../../../src/host/shared/catalog-ui/accounts';
import type {NeteaseAccount, Playlist} from '../../../src/host/shared/rewind-ui/storage/models';

const session = {musicKey: 'key', musicId: '123', cookies: 'session=current'};
const accept = jest.fn<(cookies?: string) => Promise<typeof session>>();
const profile =
  jest.fn<
    (
      ...args: Parameters<QQMusicCatalog['profile']>
    ) => NonNullable<ReturnType<QQMusicCatalog['profile']>>
  >();
const getSession = jest.fn<() => Promise<typeof session>>();
const snapshot = jest.fn<() => CatalogAccountState>();
const save = jest.fn<(info: NeteaseAccount, api: string, select?: boolean) => Promise<void>>();
const select = jest.fn<(info: NeteaseAccount, api: string, list: Playlist[]) => Promise<void>>();
const logout = jest.fn<() => Promise<void>>();
const clear = jest.fn<(info: NeteaseAccount, api: string) => Promise<void>>();
const emit = jest.fn();
const notice = jest.fn();

jest.unstable_mockModule('../../../src/host/shared/catalog-ui/services', () => ({
  QQMusic: {
    profile,
    user_created_list: async () => [],
    getSession,
  },
}));
jest.unstable_mockModule('../../../src/host/shared/catalog-ui/services/qqmusic/session', () => ({
  getWebSession: async () => session,
  getSession,
  acceptWebSession: accept,
  parseSession: jest.fn(),
  logout,
}));
jest.unstable_mockModule('../../../src/host/shared/catalog-ui/storage/users', () => ({
  default: {snapshot, saveLoginProfile: save, selectPlaylistUser: select, clearLoginProfile: clear},
}));
jest.unstable_mockModule('../../../src/host/shared/rewind-ui/events', () => ({emitter: {emit}}));
jest.unstable_mockModule('../../../src/host/shared/rewind-ui/native/toast', () => ({
  toast: notice,
}));
jest.unstable_mockModule('../../../src/host/shared/rewind-ui/components', () => ({
  Input: undefined,
  PageContainer: undefined,
}));
jest.unstable_mockModule('../../../src/host/shared/rewind-ui/locales', () => ({
  default: {PLAYLIST_FETCH_FAILED: '歌单获取失败', FETCHING_PLAYLIST: '正在获取歌单…'},
}));
jest.unstable_mockModule('react-native', () => ({
  Dimensions: {get: () => ({width: 360, height: 800})},
  StatusBar: {currentHeight: 24},
  StyleSheet: {create: (styles: unknown) => styles},
  Keyboard: undefined,
  Modal: undefined,
  View: undefined,
}));
jest.unstable_mockModule('../../../src/host/shared/catalog-ui/AccountPage', () => ({
  default: undefined,
  AccountAction: undefined,
}));
jest.unstable_mockModule('react-native-webview', () => ({WebView: undefined}));
jest.unstable_mockModule('./qqmusic.png', () => ({default: 'qqmusic.png'}));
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
  logout.mockResolvedValue();
  getSession.mockResolvedValue(session);
  snapshot.mockReturnValue({});
  profile.mockResolvedValue({
    creator: {uin: '123', headpic: 'https://avatar.example/123', nick: '昵称'},
    mymusic: [{id: 1, title: '喜欢'}],
    mydiss: {list: []},
  });
});

const loginMessage = {nickname: '', avatarUrl: '', cookies: ''};
const account = {userId: '123', avatarUrl: 'https://avatar.example/123', nickname: '昵称'};

test('授权交给音源保存后才选用本人歌单，展示资料不保存 Cookie', async () => {
  const view = page();
  view.setState({dialog: 'web'});
  await view.onQQMusicMessage(loginMessage);
  expect(accept).toHaveBeenCalledWith('session=current');
  expect(accept.mock.invocationCallOrder[0]).toBeLessThan(save.mock.invocationCallOrder[0]);
  expect(save).toHaveBeenNthCalledWith(
    1,
    {userId: '123', avatarUrl: '', nickname: '123'},
    'qqMusic',
    true,
  );
  expect(save).toHaveBeenLastCalledWith(account, 'qqMusic');
  expect(profile).toHaveBeenCalledWith('123');
  expect(view.state.session).toEqual(account);
  expect(view.state.dialog).toBeUndefined();
  expect(notice).not.toHaveBeenCalled();
});

test('补全授权账号资料时保留已选的公开歌单用户', async () => {
  snapshot.mockReturnValue({profile: {userId: '789', nickname: '公开用户'}});
  const view = page();
  await view.loadSession();
  expect(view.state.session).toEqual(account);
  expect(save).toHaveBeenLastCalledWith(account, 'qqMusic');
  expect(select).not.toHaveBeenCalled();
  expect(emit).toHaveBeenCalledWith('UserLogined');
});

test('已匹配的完整资料从本地读取，授权后补全失败时保留授权并显示原因', async () => {
  snapshot.mockReturnValue({loginProfile: account});
  await page().loadSession();
  expect(profile).not.toHaveBeenCalled();
  profile.mockRejectedValue(new Error('资料请求失败'));
  const view = page();
  view.setState({dialog: 'web'});
  await view.onQQMusicMessage(loginMessage);
  expect(save).toHaveBeenCalledTimes(1);
  expect(view.state.session?.userId).toBe('123');
  expect(emit).toHaveBeenCalledWith('UserLogined');
  expect(notice).toHaveBeenCalledWith('资料请求失败');
});

test('可切换到有公开歌单的用户并跳过私有的喜欢列表，失败保留当前选择', async () => {
  const view = page();
  view.setState({session: account});
  const publicList = {id: 20, title: '公开歌单'};
  profile.mockResolvedValue({
    creator: {nick: '公开用户'},
    mymusic: [{id: 10, title: '喜欢', type: 0}],
    mydiss: {list: [publicList]},
  });
  await view.selectUser({userId: '789'});
  expect(profile).toHaveBeenCalledWith('789');
  expect(select).toHaveBeenCalledWith(
    {userId: '789', nickname: '公开用户', avatarUrl: undefined},
    'qqMusic',
    [publicList],
  );
  expect(view.state.session).toEqual(account);
  expect(view.state.activity).toBeUndefined();
  select.mockClear();
  profile.mockRejectedValue(new Error('读取失败'));
  await view.selectUser({userId: '456'});
  expect(select).not.toHaveBeenCalled();
  expect(notice).toHaveBeenCalledWith('读取失败');
  expect(view.state.activity).toBeUndefined();
});

test('音源拒绝授权时保留网页，关闭后忽略迟到的网页消息', async () => {
  accept.mockRejectedValue(new Error('会话保存失败'));
  const view = page();
  view.setState({dialog: 'web'});
  await view.onQQMusicMessage(loginMessage);
  expect(save).not.toHaveBeenCalled();
  expect(emit).not.toHaveBeenCalled();
  expect(view.state.dialog).toBe('web');
  expect(notice).toHaveBeenCalledWith('会话保存失败');
  view.closeDialog();
  await view.onQQMusicMessage(loginMessage);
  expect(accept).toHaveBeenCalledTimes(1);
});

test('切换登录账号在退出成功后打开网页，退出失败保留当前账号', async () => {
  const view = page();
  view.setState({session: account});
  logout.mockRejectedValueOnce(new Error('退出失败'));
  await view.logout(true);
  expect(view.state.session).toEqual(account);
  expect(view.state.dialog).toBeUndefined();
  expect(clear).not.toHaveBeenCalled();

  await view.logout(true);
  expect(logout.mock.invocationCallOrder[1]).toBeLessThan(clear.mock.invocationCallOrder[0]);
  expect(clear).toHaveBeenCalledWith(account, 'qqMusic');
  expect(view.state).toMatchObject({session: null, dialog: 'web'});
});

import {jest} from '@jest/globals';
import type {MusicAccountProfile} from '@openrewind/music';
import type {CatalogAccountState} from '../../../src/host/shared/catalog-ui/accounts';
import {qqMessage} from '../../../src/host/shared/rewind-ui/features/account/loginMessages';

const session = {musicKey: 'key', musicId: '123', cookies: 'session=current'};
const accept = jest.fn<(cookies?: string) => Promise<typeof session>>();
const getSession = jest.fn<() => Promise<typeof session>>();
const snapshot = jest.fn<() => CatalogAccountState>();
const save = jest.fn<(info: MusicAccountProfile, api: string) => Promise<void>>();
const logout = jest.fn<() => Promise<void>>();
const clear = jest.fn<(api: string) => Promise<void>>();
const emit = jest.fn();
const notice = jest.fn();

jest.unstable_mockModule('../../../src/host/shared/catalog-ui/services/qqmusic/session', () => ({
  getWebSession: async () => session,
  beginAccountSwitch: async () => {},
  getSession,
  acceptWebSession: accept,
  parseSession: jest.fn(),
  logout,
}));
jest.unstable_mockModule('../../../src/host/shared/catalog-ui/storage/users', () => ({
  default: {snapshot, saveLoginProfile: save, clearLoginProfile: clear},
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
  default: {SIGNING_OUT: '正在退出'},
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
});

const account = {userId: '123', avatarUrl: 'https://avatar.example/123', nickname: '昵称'};
const loginMessage = {nickname: account.nickname, avatarUrl: account.avatarUrl, cookies: ''};

test('授权会话交给音源后，按验证的用户标识保存网页展示资料', async () => {
  const view = page();
  view.setState({dialog: 'web'});
  await view.onQQMusicMessage(loginMessage);
  expect(accept).toHaveBeenCalledWith('session=current');
  expect(accept.mock.invocationCallOrder[0]).toBeLessThan(save.mock.invocationCallOrder[0]);
  expect(save).toHaveBeenCalledTimes(1);
  expect(save).toHaveBeenLastCalledWith(account, 'qqMusic');
  expect(view.state.session).toEqual(account);
  expect(view.state.dialog).toBeUndefined();
  expect(notice).not.toHaveBeenCalled();
});

test('授权恢复时清除其他账号的展示信息，按实际用户标识保存', async () => {
  snapshot.mockReturnValue({loginProfile: {userId: '789', nickname: '公开用户'}});
  const view = page();
  await view.loadSession();
  expect(view.state.session).toEqual({userId: '123'});
  expect(save).toHaveBeenCalledWith({userId: '123'}, 'qqMusic');
  expect(emit).toHaveBeenCalledWith('UserLogined', 'qqMusic');
});

test('缺少昵称与头像也能完成网页登录，随后按账号标识恢复', async () => {
  const view = page();
  view.setState({dialog: 'web'});
  await view.onQQMusicMessage(qqMessage.parse({cookies: ''}));
  expect(save).toHaveBeenCalledTimes(1);
  expect(view.state.session).toEqual({userId: '123'});
  expect(view.state.dialog).toBeUndefined();
  expect(emit).toHaveBeenCalledWith('UserLogined', 'qqMusic');
  snapshot.mockReturnValue({loginProfile: {userId: '123'}});
  await view.loadSession();
  expect(save).toHaveBeenCalledTimes(1);
  expect(view.state.session).toEqual({userId: '123'});
  expect(notice).not.toHaveBeenCalled();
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

test('退出成功后清除会话，退出失败保留当前账号', async () => {
  const view = page();
  view.setState({session: account});
  logout.mockRejectedValueOnce(new Error('退出失败'));
  await view.logout();
  expect(view.state.session).toEqual(account);
  expect(view.state.dialog).toBeUndefined();
  expect(clear).not.toHaveBeenCalled();

  await view.logout();
  expect(logout.mock.invocationCallOrder[1]).toBeLessThan(clear.mock.invocationCallOrder[0]);
  expect(clear).toHaveBeenCalledWith('qqMusic');
  expect(view.state).toMatchObject({session: null, dialog: undefined});
});

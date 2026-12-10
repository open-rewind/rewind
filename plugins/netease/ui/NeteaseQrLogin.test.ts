// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {jest} from '@jest/globals';
import type {NeteaseCatalog} from '@openrewind/music';
import type {UserProfile} from '../../../src/host/shared/rewind-ui/navigation/types';

const accept = jest.fn<NeteaseCatalog['acceptWebSession']>();
jest.unstable_mockModule('../../../src/host/shared/catalog-ui/services', () => ({
  Netease: {login_qr_check: async () => ({code: 803}), acceptWebSession: accept},
}));
jest.unstable_mockModule('../../../src/host/shared/rewind-ui/components/Text', () => ({
  default: undefined,
}));
jest.unstable_mockModule(
  '../../../src/host/shared/rewind-ui/locales/index',
  () => import('../../../src/host/shared/rewind-ui/locales/zh_CN'),
);
jest.unstable_mockModule('react-native', () => ({
  useColorScheme: () => 'light',
  ActivityIndicator: undefined,
  Dimensions: {get: () => ({width: 360, height: 800})},
  Image: undefined,
  Modal: undefined,
  Pressable: undefined,
  ScrollView: undefined,
  StatusBar: {currentHeight: 24},
  StyleSheet: {create: (styles: unknown) => styles},
  View: undefined,
}));
const {default: NeteaseQrLogin} = await import('./NeteaseQrLogin');

function page(onLoggedIn: (profile: UserProfile) => Promise<void>) {
  const view = new NeteaseQrLogin({onClose() {}, onLoggedIn});
  view.request = 1;
  view.setState = (update) => {
    view.state = {
      ...view.state,
      ...(typeof update === 'function' ? update(view.state, view.props) : update),
    };
  };
  return view;
}

test('803 先等待音源接纳会话，再把账号资料交给界面', async () => {
  let resolve!: (value: Awaited<ReturnType<NeteaseCatalog['acceptWebSession']>>) => void;
  accept.mockImplementation(
    () =>
      new Promise((done) => {
        resolve = done;
      }),
  );
  const loggedIn = jest.fn<(profile: UserProfile) => Promise<void>>(async () => {});
  const view = page(loggedIn);
  const poll = view.poll('qr-key', 1);
  await Promise.resolve();
  expect(accept).toHaveBeenCalled();
  expect(loggedIn).not.toHaveBeenCalled();
  resolve({code: 200, profile: {userId: 7, nickname: '账号'}});
  await poll;
  expect(loggedIn).toHaveBeenCalledWith({userId: 7, nickname: '账号'});
});

test('授权失败或二维码弹窗撤回后，不发布账号资料', async () => {
  const loggedIn = jest.fn<(profile: UserProfile) => Promise<void>>(async () => {});
  accept.mockRejectedValue(new Error('授权保存失败'));
  const failed = page(loggedIn);
  await failed.poll('qr-key', 1);
  expect(failed.state).toMatchObject({status: '授权保存失败', retry: true});
  expect(loggedIn).not.toHaveBeenCalled();

  let resolve!: (value: Awaited<ReturnType<NeteaseCatalog['acceptWebSession']>>) => void;
  accept.mockImplementation(
    () =>
      new Promise((done) => {
        resolve = done;
      }),
  );
  const closed = page(loggedIn);
  const poll = closed.poll('qr-key', 1);
  await Promise.resolve();
  closed.componentWillUnmount();
  resolve({code: 200, profile: {userId: 7, nickname: '账号'}});
  await poll;
  expect(loggedIn).not.toHaveBeenCalled();
});

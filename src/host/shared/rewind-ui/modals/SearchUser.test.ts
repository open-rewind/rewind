// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {jest} from '@jest/globals';
import type {NeteaseCatalog} from '@openrewind/music';

const search = jest.fn<NeteaseCatalog['search']>();
jest.unstable_mockModule('../../catalog-ui/services/index', () => ({Netease: {search}}));
jest.unstable_mockModule('../components/index', () => ({}));
jest.unstable_mockModule('../components/Text', () => ({default: undefined}));
jest.unstable_mockModule('../../catalog-ui/AccountPage', () => ({AccountAction: undefined}));
jest.unstable_mockModule('../locales/index', () => import('../locales/zh_CN'));
jest.unstable_mockModule('react-native', () => ({
  Dimensions: {get: () => ({width: 360, height: 800})},
  Keyboard: {dismiss() {}},
  StatusBar: {currentHeight: 24},
  StyleSheet: {create: (styles: unknown) => styles},
}));
const {default: SearchUser} = await import('../../../../../plugins/netease/ui/SearchUser');

function modal() {
  const view = new SearchUser({isOpen: true, onModalClose() {}, onSelected() {}});
  view.setState = (update) => {
    view.state = {
      ...view.state,
      ...(typeof update === 'function' ? update(view.state, view.props) : update),
    };
  };
  return view;
}

beforeEach(() => search.mockReset());

test('搜索显示平台拒绝，重试后区分无结果', async () => {
  search.mockResolvedValueOnce({code: -462, message: '请完成验证操作'});
  search.mockResolvedValueOnce({code: 200, result: {userprofiles: []}});
  const view = modal();
  view.changeSearch(' 用户 ');
  await view.searchUser();
  expect(search).toHaveBeenCalledWith({keywords: '用户', type: 1002});
  expect(view.state).toMatchObject({loading: false, message: '请完成验证操作', data: []});
  await view.searchUser();
  expect(view.state).toMatchObject({loading: false, message: '未找到用户', data: []});
});

test('修改昵称或关闭弹层后丢弃旧搜索响应', async () => {
  const oldProfile = {userId: 1, nickname: '旧用户'};
  const view = modal();
  search.mockResolvedValue({code: 200, result: {userprofiles: [oldProfile]}});

  view.changeSearch('旧用户');
  const oldSearch = view.searchUser();
  view.changeSearch('新用户');
  await oldSearch;
  expect(view.state).toMatchObject({search: '新用户', loading: false, message: null, data: []});

  const closedSearch = view.searchUser();
  view.componentWillUnmount();
  await closedSearch;
  expect(view.state.data).toEqual([]);
});

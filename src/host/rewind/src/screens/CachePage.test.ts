import {jest} from '@jest/globals';
import React from 'react';
import renderer, {act} from 'react-test-renderer';

Object.assign(globalThis, {IS_REACT_ACT_ENVIRONMENT: true});
const Host = ({children}: {children?: React.ReactNode}) =>
  React.createElement('View', {}, children);
const getCacheLimit = jest.fn<() => Promise<number>>();
const configureCacheSize = jest.fn<(size: number) => Promise<null>>();
const size = jest.fn<() => Promise<number>>();
const clearCache = jest.fn<() => Promise<null>>();
const picker = jest.fn<() => Promise<number | undefined>>();
const toast = jest.fn();
jest.unstable_mockModule('../../../shared/rewind-ui/native/audioPlayer', () => ({
  native: {getCacheLimit, configureCacheSize},
}));
jest.unstable_mockModule('../../../shared/rewind-ui/native/toast', () => ({toast}));
jest.unstable_mockModule('react-native', () => ({StyleSheet: {create: <T>(value: T) => value}}));
jest.unstable_mockModule('../../../shared/rewind-ui/components/Scrolling', () => ({
  SpringScrollView: Host,
}));
jest.unstable_mockModule('../../../shared/rewind-ui/components/index', () => ({
  PageContainer: Host,
  SettingItem: Host,
}));
jest.unstable_mockModule('../../../shared/rewind-ui/theme/icons', () => ({default: {}}));
jest.unstable_mockModule('../../../shared/rewind-ui/locales/index', () => ({default: {}}));
jest.unstable_mockModule('../../../shared/rewind-ui/utils/index', () => ({
  dialogs: {showCacheSizePicker: picker},
}));
jest.unstable_mockModule('../../../shared/rewind-ui/storage/files', () => ({
  getCurrentCache: size,
  clearCache,
  bytesToSize: String,
}));
const {default: CachePage} = await import('./CachePage');
let tree: renderer.ReactTestRenderer;
let page: InstanceType<typeof CachePage>;

beforeEach(async () => {
  jest.clearAllMocks();
  getCacheLimit.mockResolvedValue(256);
  configureCacheSize.mockResolvedValue(null);
  size.mockResolvedValue(1024);
  clearCache.mockResolvedValue(null);
  picker.mockResolvedValue(512);
  await act(async () => {
    tree = renderer.create(React.createElement(CachePage, {navigation: {goBack() {}}}));
  });
  page = tree.root.findByType(CachePage).instance as InstanceType<typeof CachePage>;
});
afterEach(async () => {
  await act(async () => tree.unmount());
});

test('缓存上限读取内核值，修改等待原生持久化后更新页面', async () => {
  expect(page.state.maxCacheSize).toBe(256);
  let resolve!: (value: null) => void;
  configureCacheSize.mockReturnValue(new Promise((done) => (resolve = done)));
  getCacheLimit.mockResolvedValue(512);
  let change!: Promise<void>;
  await act(async () => {
    change = page.onSetCacheMax();
  });
  expect(configureCacheSize).toHaveBeenCalledWith(512);
  expect(page.state.maxCacheSize).toBe(256);
  await act(async () => {
    resolve(null);
    await change;
  });
  expect(page.state.maxCacheSize).toBe(512);
});

test('重置上限和清理缓存均调用内核并读取实际结果', async () => {
  getCacheLimit.mockResolvedValue(200);
  await act(async () => page.removeSettings());
  expect(configureCacheSize).toHaveBeenLastCalledWith(200);
  expect(page.state.maxCacheSize).toBe(200);
  size.mockResolvedValue(128);
  await act(async () => page.onDelete());
  expect(clearCache).toHaveBeenCalledTimes(1);
  expect(page.state.cacheSize).toBe(128);
});

test('读取、写入和重置失败可见，写入失败保留当前上限', async () => {
  getCacheLimit.mockRejectedValue(new Error('数据库损坏'));
  await act(async () => page.getCacheLimit());
  expect(toast).toHaveBeenLastCalledWith('读取缓存设置失败：数据库损坏');
  configureCacheSize.mockRejectedValue(new Error('写入失败'));
  await act(async () => page.onSetCacheMax());
  expect(toast).toHaveBeenLastCalledWith('保存缓存设置失败：写入失败');
  expect(page.state.maxCacheSize).toBe(256);
  await act(async () => page.removeSettings());
  expect(toast).toHaveBeenLastCalledWith('重置缓存设置失败：写入失败');
  size.mockRejectedValue(new Error('服务不可用'));
  await act(async () => page.getCacheSize());
  expect(toast).toHaveBeenLastCalledWith('读取缓存大小失败：服务不可用');
});

test('取消大小选择不会写入，页面卸载后迟到读取不再更新状态', async () => {
  picker.mockResolvedValue(undefined);
  await act(async () => page.onSetCacheMax());
  expect(configureCacheSize).not.toHaveBeenCalled();
  let resolve!: (value: number) => void;
  getCacheLimit.mockReturnValue(new Promise((done) => (resolve = done)));
  const read = page.getCacheLimit();
  await act(async () => tree.unmount());
  const update = jest.spyOn(page, 'setState');
  await act(async () => {
    resolve(512);
    await read;
  });
  expect(update).not.toHaveBeenCalled();
});

import {jest} from '@jest/globals';
import React from 'react';
import renderer, {act} from 'react-test-renderer';
import zhCN from '../../../shared/rewind-ui/locales/zh_CN';
Object.assign(globalThis, {IS_REACT_ACT_ENVIRONMENT: true});
const Host = ({children}: {children?: React.ReactNode}) =>
  React.createElement('View', {}, children);
const load = jest.fn<() => Promise<unknown>>();
const save = jest.fn<(value: {key: string; data: unknown}) => Promise<void>>();
const network = jest.fn<() => Promise<{type: string}>>();
jest.unstable_mockModule('@react-native-community/netinfo', () => ({default: {fetch: network}}));
jest.unstable_mockModule('../../../shared/rewind-ui/storage/index', () => ({
  storage: {load, save},
}));
jest.unstable_mockModule('../../../shared/rewind-ui/native/toast', () => ({toast() {}}));
jest.unstable_mockModule('../../../shared/rewind-ui/native/language', () => ({
  default: {language: 'zh_CN'},
  languageNames: {zh_CN: '简体中文'},
}));
jest.unstable_mockModule('../../../shared/rewind-ui/native/restart', () => ({
  default: {restart() {}},
}));
jest.unstable_mockModule('../../../shared/rewind-ui/locales/index', () => ({default: zhCN}));
jest.unstable_mockModule('../../../shared/rewind-ui/events/index', () => ({emitter: {emit() {}}}));
jest.unstable_mockModule('../../../shared/catalog-ui/SourceMark', () => ({default: Host}));
jest.unstable_mockModule('../../../shared/rewind-ui/components/ActionMenu', () => ({
  default: Host,
}));
const sources: never[] = [];
jest.unstable_mockModule('../../../shared/rewind-ui/runtime', () => ({
  getContext: () => ({
    get() {},
    on: () => () => {},
    rewindUi: {navigate() {}},
    sources: {subscribe: () => () => {}, list: () => sources},
    ui: {pages: () => [], subscribe: () => () => {}, getRevision: () => 0},
  }),
}));
jest.unstable_mockModule('../../../shared/rewind-ui/components/Text', () => ({default: Host}));
jest.unstable_mockModule('../../../shared/rewind-ui/theme/constants', () => ({
  DEVICE_HEIGHT: 800,
  palette: {},
  COLORS: {primary: '#fff', primaryAlpha70: '#aaa', primaryAlpha10: '#333'},
}));
jest.unstable_mockModule('../../../shared/rewind-ui/components/index', () => ({
  PageContainer: Host,
  Title: Host,
  SettingItem: Host,
  Icon: Host,
  Background: Host,
}));
jest.unstable_mockModule('../../../shared/rewind-ui/components/Scrolling', () => ({
  SpringScrollView: Host,
}));
jest.unstable_mockModule('../features/settings/NotificationOption', () => ({default: Host}));
jest.unstable_mockModule('../features/settings/SettingsPage', () => ({default: Host}));
jest.unstable_mockModule('react-native', () => ({
  StyleSheet: {create: <T,>(value: T) => value},
  View: Host,
  Image: Host,
  ActivityIndicator: Host,
  ScrollView: Host,
  Text: Host,
  useColorScheme: () => 'light',
  Switch: Host,
  Pressable: Host,
  NativeModules: {},
  Modal: Host,
  TouchableOpacity: Host,
  TouchableNativeFeedback: Host,
  BackHandler: {addEventListener: () => ({remove() {}})},
}));
const {default: Settings} = await import('./Settings');
const {default: NotificationSettings} = await import('./MusicNotificationPage');
const {defaultSettings} = await import('../../../shared/rewind-ui/settings/defaults');
const {default: notification} = await import('../../../shared/rewind-ui/settings/notification');
const {audioQuality} = await import('../../../shared/rewind-ui/settings/audioQuality');

test('播放与下载使用各自的宿主音质，默认标准音质', async () => {
  load.mockResolvedValue({wifi: 'high', cellular: 'standard', download: 'standard'});
  network.mockResolvedValueOnce({type: 'wifi'}).mockResolvedValueOnce({type: 'cellular'});
  expect(await audioQuality('stream')).toBe('high');
  expect(await audioQuality('stream')).toBe('standard');
  expect(await audioQuality('download')).toBe('standard');
  load.mockResolvedValue({wifi: 'standard', cellular: 'standard', download: 'high'});
  expect(await audioQuality('download')).toBe('high');
  load.mockRejectedValueOnce(Object.assign(new Error('缺少设置'), {name: 'NotFoundError'}));
  expect(await audioQuality('stream')).toBe('standard');
  expect(network).toHaveBeenCalledTimes(2);
});

test('资料库偏好落盘后更新，停用在线音源后隐藏音质入口', async () => {
  load.mockResolvedValue(defaultSettings);
  let tree!: renderer.ReactTestRenderer;
  await act(async () => {
    tree = renderer.create(<Settings navigation={{goBack() {}}} />);
  });
  expect(tree.root.findAllByProps({title: zhCN.AUDIO_QUALITY})).toHaveLength(0);
  const row = () => tree.root.findByProps({title: zhCN.ADD_PLAYLIST_SONGS_TO_LIBRARY});
  expect(row().props.checked).toBe(false);
  await act(async () => row().props.onPress());
  expect(save).toHaveBeenLastCalledWith({
    key: 'settings',
    data: {
      ...defaultSettings,
      addPlaylistSongsToLibrary: {...defaultSettings.addPlaylistSongsToLibrary, on: true},
    },
  });
  expect(row().props.checked).toBe(true);
  await act(async () => tree.unmount());
});

test('播放设置保留缓存管理，歌词字号和已下载由对应页面管理', async () => {
  load.mockResolvedValue(defaultSettings);
  let tree!: renderer.ReactTestRenderer;
  await act(async () => {
    tree = renderer.create(<Settings navigation={{goBack() {}}} />);
  });
  expect(tree.root.findByProps({title: zhCN.PLAYBACK_CACHE}).props.onPress).toBeDefined();
  expect(tree.root.findAllByProps({title: zhCN.LYRIC_FONT_SIZE})).toHaveLength(0);
  expect(tree.root.findAllByProps({title: zhCN.LIBRARY_DOWNLOADS})).toHaveLength(0);
  await act(async () => tree.unmount());
});

test('通知开关在 React 提交后持久化最新值', async () => {
  load.mockResolvedValue(notification.configObject);
  save.mockClear();
  let tree!: renderer.ReactTestRenderer;
  await act(async () => {
    tree = renderer.create(<NotificationSettings navigation={{goBack() {}}} />);
  });
  const page = tree.root.findByType(NotificationSettings).instance as InstanceType<
    typeof NotificationSettings
  >;
  await act(async () => page.onSwitch('play'));
  expect(save).toHaveBeenLastCalledWith({key: 'musicNotification', data: page.state.config});
  expect(page.state.config.play.on).toBe(false);
  expect(notification.configObject.play.on).toBe(true);
  await act(async () => tree.unmount());
});

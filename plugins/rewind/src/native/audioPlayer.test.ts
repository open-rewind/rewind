import {expect, jest, test} from '@jest/globals';
import type {NotificationControl} from './audioPlayer';

const enableControl = jest.fn();
jest.unstable_mockModule('react-native', () => ({
  NativeModules: {RewindAudioControls: {enableControl}},
}));
jest.unstable_mockModule('../native/language', () => ({default: {language: 'zh_CN'}}));
const {default: AudioControls} = await import('./audioPlayer');
const {default: notification} = await import('../settings/notification');

test('全部通知选项映射到官方内核接受的控制名，保留开关值', () => {
  const names: Record<NotificationControl, string> = {
    prev: 'previousTrack',
    play: 'playPause',
    next: 'nextTrack',
    stop: 'stop',
    seekbar: 'seek',
  };
  for (const control of notification.configKeys) {
    AudioControls.enableControl(control, true);
    expect(enableControl).toHaveBeenLastCalledWith(names[control], true);
    AudioControls.enableControl(control, false);
    expect(enableControl).toHaveBeenLastCalledWith(names[control], false);
  }
  expect(enableControl).toHaveBeenCalledTimes(10);
});

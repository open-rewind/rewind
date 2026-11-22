import {NativeModules} from 'react-native';

export type NotificationControl = 'prev' | 'play' | 'next' | 'stop' | 'seekbar';
type NativeControl = 'previousTrack' | 'playPause' | 'nextTrack' | 'stop' | 'seek';
const notificationControls: Record<NotificationControl, NativeControl> = {
  prev: 'previousTrack',
  play: 'playPause',
  next: 'nextTrack',
  stop: 'stop',
  seekbar: 'seek',
};

export interface NativeAudioControls {
  getSystemVolume(callback: (error: null, info: {volume: number}) => void): void;
  setSystemVolume(value: number): void;
  showSystemStreamVolumeUI(): void;
  openEqualizer(): Promise<null>;
  setHandleAudioFocus(enabled: boolean): void;
  enableControl(name: NativeControl, enabled: boolean): void;
  configureCacheSize(megabytes: number): Promise<null>;
  getCacheLimit(): Promise<number>;
  getCacheSize(): Promise<number>;
  clearCache(): Promise<null>;
}
export const native = NativeModules.RewindAudioControls as NativeAudioControls;
export default class AudioControls {
  static getSystemVolume(callback: (error: null, info: {volume: number}) => void) {
    native.getSystemVolume(callback);
  }
  static setSystemVolume(value: number) {
    native.setSystemVolume(value);
  }
  static showSystemStreamVolumeUI() {
    native.showSystemStreamVolumeUI();
  }
  static openEqualizer() {
    return native.openEqualizer();
  }
  static setHandleAudioFocus(enabled: boolean) {
    native.setHandleAudioFocus(enabled);
  }
  static enableControl(name: NotificationControl, enabled: boolean) {
    native.enableControl(notificationControls[name], enabled);
  }
}

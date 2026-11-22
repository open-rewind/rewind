import {NativeModules} from 'react-native';

export interface NativeAudioControls {
  getSystemVolume(callback: (error: null, info: {volume: number}) => void): void;
  setSystemVolume(value: number): void;
  showSystemStreamVolumeUI(): void;
  openEqualizer(): Promise<null>;
  setHandleAudioFocus(enabled: boolean): void;
  enableControl(name: string, enabled: boolean): void;
  configureCacheSize(megabytes: number): Promise<null>;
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
  static enableControl(name: string, enabled: boolean) {
    native.enableControl(name, enabled);
  }
}

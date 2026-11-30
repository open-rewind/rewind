import * as ReactNative from 'react-native';
const _ = ReactNative.Dimensions.get('screen');
export const DEVICE_WIDTH = _.width;
export const DEVICE_HEIGHT = _.height;
export const STATUS_BAR_HEIGHT = ReactNative.StatusBar.currentHeight!;
export const ITEM_HEIGHT = 70;
export const SPINKIT_SIZE = 60;
const color = (name: string, fallback: string) =>
  ReactNative.Platform?.OS === 'android'
    ? ReactNative.PlatformColor(`@color/rewind_${name}`)
    : fallback;
export const palette = {
  background: color('background', '#151816'),
  surface: color('surface', '#202522'),
  elevated: color('elevated', '#2a322c'),
  border: color('border', '#374039'),
  text: color('text', '#f4f3ee'),
  secondaryText: color('secondary', '#b8c2b9'),
  accent: color('accent', '#cee7cf'),
  onAccent: color('on_accent', '#18291d'),
  danger: color('danger', '#ffb5a9'),
};
export const COLORS = {
  primary: '#fff',
  primaryAlpha70: 'rgba(255,255,255,0.7)',
  primaryAlpha50: 'rgba(255,255,255,0.5)',
  primaryAlpha20: 'rgba(255,255,255,0.2)',
  primaryAlpha10: 'rgba(255,255,255,0.1)',
  secondary: '#e0e0e0',
};

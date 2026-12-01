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
  background: color('background', '#101012'),
  surface: color('surface', '#1c1c1f'),
  elevated: color('elevated', '#2c2c30'),
  border: color('border', '#39393e'),
  text: color('text', '#f5f5f7'),
  secondaryText: color('secondary', '#bcbcc4'),
  accent: color('accent', '#78b4ff'),
  onAccent: color('on_accent', '#06182f'),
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

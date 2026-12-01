import * as ReactNative from 'react-native';
import {displayColors} from './artworkColors';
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
const dark = displayColors(false);
export const palette = {
  background: color('background', dark.page),
  surface: color('surface', dark.bar),
  elevated: color('elevated', dark.elevated),
  border: color('border', dark.border),
  text: color('text', dark.text),
  secondaryText: color('secondary', dark.secondaryText),
  accent: color('accent', dark.accent),
  onAccent: color('on_accent', dark.onAccent),
  danger: color('danger', dark.danger),
};
const roles = new Map<ReactNative.ColorValue, keyof typeof dark>([
  [palette.background, 'page'],
  [palette.surface, 'bar'],
  [palette.elevated, 'elevated'],
  [palette.border, 'border'],
  [palette.text, 'text'],
  [palette.secondaryText, 'secondaryText'],
  [palette.accent, 'accent'],
  [palette.onAccent, 'onAccent'],
  [palette.danger, 'danger'],
]);
export function resolvePaletteColor(value: ReactNative.ColorValue, colors: typeof dark) {
  const role = roles.get(value);
  return role ? colors[role] : value;
}
export const COLORS = {
  primary: '#fff',
  primaryAlpha70: 'rgba(255,255,255,0.7)',
  primaryAlpha50: 'rgba(255,255,255,0.5)',
  primaryAlpha20: 'rgba(255,255,255,0.2)',
  primaryAlpha10: 'rgba(255,255,255,0.1)',
  secondary: '#e0e0e0',
};

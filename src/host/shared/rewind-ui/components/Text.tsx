import React from 'react';
import {StyleSheet, Text as NativeText} from 'react-native';
import type {TextProps} from 'react-native';
import {resolvePaletteColor} from '../theme/constants';
import {useDisplayColors} from '../theme/useDisplayColors';

export default React.forwardRef<React.ComponentRef<typeof NativeText>, TextProps>(function Text(
  {style, ...props},
  ref,
) {
  const colors = useDisplayColors();
  const value = StyleSheet.flatten(style)?.color;
  const color = value == null ? colors.text : resolvePaletteColor(value, colors);
  return <NativeText {...props} ref={ref} style={[style, {color}]} />;
});

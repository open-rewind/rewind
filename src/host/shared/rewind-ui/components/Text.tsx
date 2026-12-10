import React from 'react';
import {Text as NativeText} from 'react-native';
import type {TextProps} from 'react-native';
import {useDisplayColors} from '../theme/useDisplayColors';

export default React.forwardRef<React.ComponentRef<typeof NativeText>, TextProps>(function Text(
  {style, ...props},
  ref,
) {
  const colors = useDisplayColors();
  return <NativeText {...props} ref={ref} style={[{color: colors.text}, style]} />;
});

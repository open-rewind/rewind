import React from 'react';
import {View, TouchableOpacity} from 'react-native';
import createIconSet from 'react-native-vector-icons/lib/create-icon-set';
import glyphs from '../theme/iconGlyphs';
import {palette, resolvePaletteColor} from '../theme/constants';
import {useDisplayColors} from '../theme/useDisplayColors';
import type {
  ColorValue,
  StyleProp,
  TextStyle,
  TouchableOpacityProps,
  ViewStyle,
} from 'react-native';

export interface IconProps extends Omit<TouchableOpacityProps, 'style'> {
  style?: StyleProp<ViewStyle>;
  name: string;
  size?: number;
  color?: ColorValue;
  iconStyle?: StyleProp<TextStyle>;
  component?: React.ComponentType<
    Omit<TouchableOpacityProps, 'style'> & {style?: StyleProp<ViewStyle>}
  >;
  underlayColor?: ColorValue;
  reverse?: boolean;
  raised?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
  reverseColor?: ColorValue;
}

const Glyph = createIconSet(glyphs, 'Material Design Icons', 'MaterialCommunityIcons.ttf');
export default function Icon({
  name,
  size = 24,
  color = palette.text,
  iconStyle,
  component,
  underlayColor: _underlayColor,
  reverse = false,
  raised = false,
  containerStyle,
  style,
  reverseColor = palette.onAccent,
  onPress,
  ...props
}: IconProps) {
  const Container = component || (onPress ? TouchableOpacity : View);
  const colors = useDisplayColors();
  const foreground = resolvePaletteColor(color, colors);
  return (
    <Container
      {...props}
      onPress={onPress}
      style={[
        (reverse || raised) && {borderRadius: size + 4, height: size * 2 + 4, width: size * 2 + 4},
        raised && {elevation: 2},
        {
          backgroundColor: reverse ? foreground : raised ? colors.elevated : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
        },
        containerStyle,
        style,
      ]}
    >
      <Glyph
        name={name}
        size={size}
        color={reverse ? resolvePaletteColor(reverseColor, colors) : foreground}
        style={[{backgroundColor: 'transparent'}, iconStyle]}
      />
    </Container>
  );
}

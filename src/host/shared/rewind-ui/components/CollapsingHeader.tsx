// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {type ReactNode, useContext} from 'react';
import {StyleSheet, Text, View} from 'react-native';
import Animated, {interpolate, useAnimatedStyle, type SharedValue} from 'react-native-reanimated';
import {useDisplayColors} from '../theme/useDisplayColors';
import {ReducedMotionContext} from '../theme/motion';

export const collapsedHeaderHeight = 48;

export function LargeHeading({title, actions}: {title: string; actions?: ReactNode}) {
  const colors = useDisplayColors();
  return (
    <View style={styles.large}>
      <Text
        accessibilityRole="header"
        numberOfLines={1}
        adjustsFontSizeToFit
        style={[styles.title, {color: colors.text}]}
      >
        {title}
      </Text>
      {actions}
    </View>
  );
}

export default function CollapsingHeader({
  title,
  offset,
  actions,
  leading,
}: {
  title: string;
  offset: SharedValue<number>;
  actions?: ReactNode;
  leading?: ReactNode;
}) {
  const colors = useDisplayColors();
  const reduced = useContext(ReducedMotionContext);
  const chrome = useAnimatedStyle(() => ({
    opacity: reduced
      ? Number(offset.get() > 36)
      : interpolate(offset.get(), [15, 52], [0, 1], 'clamp'),
  }));
  return (
    <View style={styles.container} pointerEvents="box-none">
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          chrome,
          {
            backgroundColor: colors.glass,
            borderBottomColor: colors.hairline,
            borderBottomWidth: 0.5,
          },
        ]}
      />
      {leading}
      <Animated.View
        pointerEvents="none"
        importantForAccessibility="no-hide-descendants"
        style={[styles.compact, !!leading && styles.withLeading, chrome]}
      >
        <Text numberOfLines={1} style={[styles.compactTitle, {color: colors.text}]}>
          {title}
        </Text>
      </Animated.View>
      {actions && <Animated.View style={[styles.actions, chrome]}>{actions}</Animated.View>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
  },
  large: {minHeight: 58, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', gap: 8},
  actions: {flexDirection: 'row', alignItems: 'center', gap: 8, paddingRight: 20},
  title: {fontSize: 32, fontWeight: '700', flex: 1},
  compact: {flex: 1, justifyContent: 'center', paddingHorizontal: 20},
  withLeading: {paddingLeft: 0},
  compactTitle: {fontSize: 17, fontWeight: '600'},
});

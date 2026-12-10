// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useContext, useEffect} from 'react';
import {StyleSheet, View} from 'react-native';
import Animated, {
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import {ReducedMotionContext} from '../theme/motion';

export default function EqualizerBars({color, playing}: {color: string; playing: boolean}) {
  const reduced = useContext(ReducedMotionContext);
  const value = useSharedValue(0);
  useEffect(() => {
    if (playing && !reduced) value.set(withRepeat(withTiming(1, {duration: 360}), -1, true));
    else value.set(0);
    return () => cancelAnimation(value);
  }, [playing, reduced, value]);
  const left = useAnimatedStyle(() => ({
    transform: [{scaleY: interpolate(value.get(), [0, 1], [0.4, 0.95])}],
  }));
  const middle = useAnimatedStyle(() => ({
    transform: [{scaleY: interpolate(value.get(), [0, 1], [1, 0.42])}],
  }));
  const right = useAnimatedStyle(() => ({
    transform: [{scaleY: interpolate(value.get(), [0, 1], [0.63, 0.78])}],
  }));
  return (
    <View style={styles.bars} importantForAccessibility="no-hide-descendants">
      <Animated.View style={[styles.bar, {backgroundColor: color}, left]} />
      <Animated.View style={[styles.bar, {backgroundColor: color}, middle]} />
      <Animated.View style={[styles.bar, {backgroundColor: color}, right]} />
    </View>
  );
}
const styles = StyleSheet.create({
  bars: {flexDirection: 'row', alignItems: 'center', gap: 2},
  bar: {width: 3, height: 14, borderRadius: 2, transformOrigin: 'bottom'},
});

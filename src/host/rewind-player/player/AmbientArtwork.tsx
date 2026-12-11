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
import LinearGradient from 'react-native-linear-gradient';
import {ReducedMotionContext} from '../../shared/rewind-ui/theme/motion';

const fallback = ['#834644', '#574252', '#514033', '#3c3655'];
const transparent = (color: string) => color + '00';

export default function AmbientArtwork({
  colors,
  highContrast,
}: {
  colors?: readonly string[];
  highContrast: boolean;
}) {
  const reduced = useContext(ReducedMotionContext);
  const offset = useSharedValue(0);
  useEffect(() => {
    if (!reduced && !highContrast)
      offset.set(withRepeat(withTiming(1, {duration: 12500}), -1, true));
    else offset.set(0);
    return () => cancelAnimation(offset);
  }, [highContrast, offset, reduced]);
  const first = useAnimatedStyle(() => ({
    transform: [
      {translateX: interpolate(offset.get(), [0, 1], [-44, 34])},
      {translateY: offset.get() * 35},
    ],
  }));
  const second = useAnimatedStyle(() => ({
    transform: [
      {translateX: interpolate(offset.get(), [0, 1], [32, -20])},
      {translateY: offset.get() * -44},
    ],
  }));
  const [a, b, c, d] = fallback.map(
    (color, i) => colors?.[i] ?? colors?.[i % (colors.length || 1)] ?? color,
  );
  return (
    <View pointerEvents="none" style={[styles.backdrop, highContrast && {backgroundColor: '#000'}]}>
      {!highContrast && (
        <>
          <Animated.View style={[styles.field, first]}>
            <LinearGradient
              colors={[a, transparent(a), b]}
              start={{x: 0, y: 0}}
              end={{x: 1, y: 1}}
              style={StyleSheet.absoluteFill}
            />
          </Animated.View>
          <Animated.View style={[styles.field, second]}>
            <LinearGradient
              colors={[transparent(c), c + 'b0', transparent(d), d]}
              start={{x: 1, y: 0}}
              end={{x: 0, y: 1}}
              style={StyleSheet.absoluteFill}
            />
          </Animated.View>
          <LinearGradient
            colors={['#05040842', '#09070a66', '#0b090cc2']}
            style={StyleSheet.absoluteFill}
          />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {...StyleSheet.absoluteFill, overflow: 'hidden', backgroundColor: '#1d151b'},
  field: {position: 'absolute', top: -70, left: -55, right: -55, bottom: -65},
});

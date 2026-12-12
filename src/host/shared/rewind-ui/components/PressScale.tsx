// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useContext, useState} from 'react';
import {Pressable, type PressableProps} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import {ReducedMotionContext, motion} from '../theme/motion';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export default function PressScale({
  activeScale = 0.97,
  onPressIn,
  onPressOut,
  style,
  ...props
}: PressableProps & {activeScale?: number}) {
  const [pressed, setPressed] = useState(false);
  const reduced = useContext(ReducedMotionContext);
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({transform: [{scale: scale.get()}]}));
  return (
    <AnimatedPressable
      {...props}
      style={[typeof style === 'function' ? style({pressed}) : style, animated]}
      onPressIn={(event) => {
        if (typeof style === 'function') setPressed(true);
        if (!reduced) scale.set(withTiming(activeScale, {duration: motion.press}));
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        if (typeof style === 'function') setPressed(false);
        scale.set(reduced ? 1 : withSpring(1, motion.POP));
        onPressOut?.(event);
      }}
    />
  );
}

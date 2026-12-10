// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useContext, useEffect, useSyncExternalStore} from 'react';
import {StyleSheet, View} from 'react-native';
import {
  GestureDetector,
  useExclusiveGestures,
  usePanGesture,
  useTapGesture,
} from 'react-native-gesture-handler';
import Animated, {
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import {scheduleOnRN} from 'react-native-worklets';
import Text from '../../shared/rewind-ui/components/Text';
import {ReducedMotionContext, motion} from '../../shared/rewind-ui/theme/motion';
import timeFormatter from '../../shared/rewind-ui/utils/timeFormatter';
import type {PlaybackPosition} from './PlayerPresentation';

export interface SeekBarProps {
  duration: number;
  position: PlaybackPosition;
  loaded: boolean;
  slidingStart(): void;
  slidingEnd(value: number): void;
  slidingPreview(value: number): void;
  slidingCancel(): void;
}

export default function SeekBar({
  duration,
  position,
  loaded,
  slidingStart,
  slidingEnd,
  slidingPreview,
  slidingCancel,
}: SeekBarProps) {
  const currentTime = useSyncExternalStore(position.subscribe, position.snapshot);
  const reduced = useContext(ReducedMotionContext);
  const ratio = useSharedValue(0);
  const width = useSharedValue(0);
  const stretch = useSharedValue(1);
  const dragging = useSharedValue(false);
  const disabled = !loaded || duration <= 0;
  useEffect(() => {
    if (!dragging.get()) ratio.set(disabled ? 0 : Math.min(1, Math.max(0, currentTime / duration)));
  }, [currentTime, disabled, dragging, duration, ratio]);
  const transform = useAnimatedStyle(() => ({transform: [{scaleX: Math.max(0.001, ratio.get())}]}));
  const height = useAnimatedStyle(() => ({transform: [{scaleY: stretch.get()}]}));
  useAnimatedReaction(
    () => (dragging.get() ? Math.floor(ratio.get() * duration) : undefined),
    (value, previous) => {
      if (value !== undefined && value !== previous) scheduleOnRN(slidingPreview, value);
    },
  );
  const gesture = usePanGesture({
    enabled: !disabled,
    minDistance: 3,
    onActivate: ({x}) => {
      if (!width.get()) return;
      dragging.set(true);
      stretch.set(reduced ? 1 : withSpring(2, motion.POP));
      scheduleOnRN(slidingStart);
      ratio.set(Math.min(1, Math.max(0, x / width.get())));
    },
    onUpdate: ({x}) => ratio.set(Math.min(1, Math.max(0, x / Math.max(1, width.get())))),
    onDeactivate: ({canceled}) => {
      if (!dragging.get()) return;
      dragging.set(false);
      stretch.set(reduced ? 1 : withSpring(1, motion.POP));
      if (canceled) scheduleOnRN(slidingCancel);
      else scheduleOnRN(slidingEnd, ratio.get() * duration);
    },
  });
  const tap = useTapGesture({
    enabled: !disabled,
    onDeactivate: ({x, canceled}) => {
      if (canceled || !width.get()) return;
      const next = Math.min(1, Math.max(0, x / width.get()));
      ratio.set(next);
      scheduleOnRN(slidingEnd, next * duration);
    },
  });
  const seek = useExclusiveGestures(gesture, tap);
  return (
    <>
      <GestureDetector gesture={seek}>
        <View
          accessibilityRole="adjustable"
          accessibilityLabel="播放进度"
          accessibilityState={{disabled}}
          accessibilityValue={{min: 0, max: Math.round(duration), now: Math.round(currentTime)}}
          accessibilityActions={[{name: 'increment'}, {name: 'decrement'}]}
          onAccessibilityAction={({nativeEvent}) => {
            if (disabled) return;
            const change = nativeEvent.actionName === 'increment' ? 5 : -5;
            slidingEnd(Math.max(0, Math.min(duration, currentTime + change)));
          }}
          onLayout={({nativeEvent}) => width.set(nativeEvent.layout.width)}
          style={styles.target}
        >
          <Animated.View pointerEvents="none" style={[styles.track, height]}>
            <Animated.View style={[styles.fill, transform]} />
          </Animated.View>
        </View>
      </GestureDetector>
      <View style={styles.times}>
        <Text style={styles.time}>{timeFormatter.parseTime(currentTime)}</Text>
        <Text style={styles.time}>
          −{timeFormatter.parseTime(Math.max(0, duration - currentTime))}
        </Text>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  target: {width: '100%', height: 34, justifyContent: 'center'},
  track: {height: 5, borderRadius: 4, backgroundColor: '#ffffff40', overflow: 'hidden'},
  fill: {height: 5, borderRadius: 4, backgroundColor: '#fff', transformOrigin: 'left center'},
  times: {flexDirection: 'row', justifyContent: 'space-between', marginTop: -1, marginBottom: 4},
  time: {fontSize: 12, color: '#e8e5e9', fontVariant: ['tabular-nums']},
});

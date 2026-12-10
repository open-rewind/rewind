// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useContext, type ReactNode} from 'react';
import {Pressable, StyleSheet, View} from 'react-native';
import {GestureDetector, usePanGesture} from 'react-native-gesture-handler';
import Animated, {useAnimatedStyle, useSharedValue, withSpring} from 'react-native-reanimated';
import {scheduleOnRN} from 'react-native-worklets';
import {ReducedMotionContext, motion} from '../../shared/rewind-ui/theme/motion';
import Icon from '../../shared/rewind-ui/components/Icon';

export default function QueueDrag({
  title,
  children,
  height,
  before,
  after,
  start,
  finish,
  move,
  remove,
}: {
  title: string;
  children: ReactNode;
  height: number;
  before: number;
  after: number;
  start(): void;
  finish(commit: boolean, offset: number): void;
  move(direction: 'earlier' | 'later'): void;
  remove(): void;
}) {
  const reduced = useContext(ReducedMotionContext);
  const offset = useSharedValue(0);
  const lifted = useSharedValue(false);
  const swipe = useSharedValue(0);
  const reveal = useSharedValue(0);
  const row = useAnimatedStyle(() => ({
    transform: [
      {translateY: reduced ? 0 : offset.get()},
      {translateX: reduced ? reveal.get() : swipe.get()},
    ],
    zIndex: lifted.get() ? 10 : 0,
    elevation: lifted.get() ? 12 : 0,
    backgroundColor: lifted.get() ? '#3b333e' : 'transparent',
  }));
  const reorder = usePanGesture({
    activeOffsetY: [-4, 4],
    onActivate: () => {
      lifted.set(true);
      scheduleOnRN(start);
    },
    onUpdate: ({translationY}) =>
      offset.set(Math.min(after * height, Math.max(-before * height, translationY))),
    onDeactivate: ({canceled, translationY}) => {
      lifted.set(false);
      offset.set(0);
      scheduleOnRN(finish, !canceled, translationY);
    },
  });
  const removeGesture = usePanGesture({
    activeOffsetX: [-12, 12],
    failOffsetY: [-10, 10],
    onUpdate: ({translationX}) =>
      swipe.set(Math.min(0, Math.max(-64, reveal.get() + translationX))),
    onDeactivate: ({canceled, translationX}) => {
      const target = canceled ? reveal.get() : reveal.get() + translationX < -30 ? -64 : 0;
      reveal.set(target);
      swipe.set(reduced ? target : withSpring(target, motion.SNAP));
    },
  });
  const action = useAnimatedStyle(() => ({opacity: Math.min(1, Math.abs(swipe.get()) / 55)}));
  return (
    <View style={{height}}>
      <Animated.View style={[styles.remove, action]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={'移出队列 ' + title}
          style={styles.handle}
          onPress={remove}
        >
          <Icon name="close" color="#fff" size={22} />
        </Pressable>
      </Animated.View>
      <Animated.View style={[styles.row, row]}>
        <GestureDetector gesture={removeGesture}>
          <View style={styles.main} collapsable={false}>
            {children}
          </View>
        </GestureDetector>
        <GestureDetector gesture={reorder}>
          <View
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel={'调整顺序 ' + title}
            accessibilityActions={[
              {name: 'decrement', label: '上移'},
              {name: 'increment', label: '下移'},
              {name: 'remove', label: '移出队列'},
            ]}
            onAccessibilityAction={({nativeEvent: {actionName}}) => {
              if (actionName === 'remove') remove();
              if (actionName === 'decrement' || actionName === 'increment')
                move(actionName === 'decrement' ? 'earlier' : 'later');
            }}
            style={styles.handle}
          >
            <Icon name="menu" color="#e8e5e9" size={22} />
          </View>
        </GestureDetector>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  remove: {
    position: 'absolute',
    right: 0,
    height: '100%',
    width: 64,
    borderRadius: 8,
    backgroundColor: '#b92736',
    justifyContent: 'center',
  },
  handle: {width: 52, height: '100%', alignItems: 'center', justifyContent: 'center'},
  row: {height: '100%', flexDirection: 'row', alignItems: 'center', borderRadius: 8},
  main: {flex: 1, height: '100%'},
});

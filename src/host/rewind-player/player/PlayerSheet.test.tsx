// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import React, {useState} from 'react';
import renderer, {act} from 'react-test-renderer';
import {jest} from '@jest/globals';
import type {PanGestureConfig, PanGestureActiveEvent} from 'react-native-gesture-handler';
import type {SharedValue} from 'react-native-reanimated';

Object.assign(globalThis, {IS_REACT_ACT_ENVIRONMENT: true});
class Value {
  constructor(public value: number) {}
  set(value: number) {
    this.value = value;
  }
  get() {
    return this.value;
  }
}
let handlers: PanGestureConfig;
let progress: SharedValue<number>;
let back: () => boolean;
const activate = jest.fn();
const deactivate = jest.fn();
jest.unstable_mockModule('../../shared/rewind-ui/native/wakeLock', () => ({
  default: {activate, deactivate},
}));
const View = ({children}: React.PropsWithChildren) => React.createElement('View', {}, children);
jest.unstable_mockModule('react-native', () => ({
  View,
  StyleSheet: {create: <T,>(styles: T) => styles},
  useWindowDimensions: () => ({height: 800, width: 400}),
  BackHandler: {
    addEventListener: (_: string, callback: () => boolean) => {
      back = callback;
      return {remove() {}};
    },
  },
}));
const finish = (target: number, _: unknown, done: (finished: boolean) => void) => {
  done(true);
  return target;
};
jest.unstable_mockModule('react-native-reanimated', () => ({
  default: {View},
  cancelAnimation: jest.fn(),
  Easing: {out: jest.fn(), cubic: jest.fn()},
  interpolate: jest.fn(),
  useAnimatedStyle: jest.fn(),
  useSharedValue: (initial: number) => useState(() => new Value(initial))[0],
  withSpring: finish,
  withTiming: finish,
}));
jest.unstable_mockModule('react-native-worklets', () => ({
  scheduleOnRN: (callback: (...args: unknown[]) => void, ...args: unknown[]) => callback(...args),
}));
jest.unstable_mockModule('react-native-gesture-handler', () => ({
  GestureDetector: View,
  usePanGesture(config: PanGestureConfig) {
    handlers = config;
    return config;
  },
}));
const {default: Sheet} = await import('./PlayerSheet');
const gesture = (translationY: number, canceled = false) =>
  ({translationY, velocityY: 0, canceled}) as PanGestureActiveEvent & {canceled: boolean};

test('播放器随可见性保持亮屏，进入评论或卸载时释放窗口标记', async () => {
  const onDismissed = jest.fn();
  const sheet = (expanded: boolean) => (
    <Sheet
      expanded={expanded}
      bottomInset={0}
      showMini
      onOpen={jest.fn()}
      onClose={jest.fn()}
      onBack={jest.fn()}
      onDismissed={onDismissed}
      mini={() => <View />}
    >
      {() => <View />}
    </Sheet>
  );
  let tree!: renderer.ReactTestRenderer;
  await act(async () => {
    tree = renderer.create(sheet(true));
  });
  expect(activate).toHaveBeenCalledTimes(1);
  expect(onDismissed).not.toHaveBeenCalled();
  await act(async () => tree.update(sheet(false)));
  expect(deactivate).toHaveBeenCalledTimes(1);
  expect(onDismissed).toHaveBeenCalledTimes(1);
  await act(async () => tree.update(sheet(true)));
  expect(activate).toHaveBeenCalledTimes(2);
  await act(async () => tree.unmount());
  expect(deactivate).toHaveBeenCalledTimes(2);
  expect(onDismissed).toHaveBeenCalledTimes(1);
});

test('纵向拖动跟手、允许回拖和系统中断，横向滑动留给切歌', async () => {
  const onOpen = jest.fn();
  const onClose = jest.fn();
  const onBack = jest.fn();
  function Surface() {
    const [expanded, setExpanded] = useState(false);
    return (
      <Sheet
        expanded={expanded}
        bottomInset={36}
        showMini
        onOpen={() => {
          onOpen();
          setExpanded(true);
        }}
        onClose={() => {
          onClose();
          setExpanded(false);
        }}
        onBack={onBack}
        mini={() => <View />}
      >
        {(value) => {
          progress = value;
          return <View />;
        }}
      </Sheet>
    );
  }
  let tree!: renderer.ReactTestRenderer;
  await act(async () => {
    tree = renderer.create(<Surface />);
  });
  expect(handlers.failOffsetX).toEqual([-10, 10]);
  expect(handlers.activeOffsetY).toBe(-8);
  await act(async () => {
    handlers.onActivate?.(gesture(-12));
  });
  const move = handlers.onUpdate as (event: PanGestureActiveEvent) => void;
  move(gesture(-350));
  expect(progress.get()).toBeCloseTo(0.5014, 4);
  move(gesture(-50));
  expect(progress.get()).toBeCloseTo(0.0714, 3);
  await act(async () => {
    handlers.onDeactivate?.(gesture(-50));
  });
  expect(progress.get()).toBe(0);
  expect(onOpen).not.toHaveBeenCalled();
  await act(async () => {
    handlers.onActivate?.(gesture(-12));
    handlers.onDeactivate?.(gesture(-350));
  });
  expect(onOpen).toHaveBeenCalledTimes(1);
  expect(progress.get()).toBe(1);
  expect(handlers.activeOffsetY).toBe(8);
  await act(async () => {
    handlers.onActivate?.(gesture(8));
    move(gesture(350));
    expect(progress.get()).toBeCloseTo(0.4986, 4);
    move(gesture(1));
    handlers.onDeactivate?.(gesture(1));
  });
  expect(progress.get()).toBe(1);
  expect(onClose).not.toHaveBeenCalled();
  progress.set(0.8);
  await act(async () => {
    handlers.onActivate?.(gesture(12));
  });
  move(gesture(140));
  expect(progress.get()).toBeCloseTo(0.6);
  await act(async () => {
    handlers.onDeactivate?.(gesture(140, true));
  });
  expect(progress.get()).toBe(1);
  expect(onClose).not.toHaveBeenCalled();
  back();
  expect(onBack).toHaveBeenCalledTimes(1);
  await act(async () => tree.unmount());
});

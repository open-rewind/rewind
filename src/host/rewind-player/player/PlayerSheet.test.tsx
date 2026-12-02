// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import React, {useState} from 'react';
import renderer, {act} from 'react-test-renderer';
import {jest} from '@jest/globals';
import type {
  PanResponderCallbacks,
  PanResponderGestureState,
  GestureResponderEvent,
} from 'react-native';

Object.assign(globalThis, {IS_REACT_ACT_ENVIRONMENT: true});
class Value {
  constructor(public value: number) {}
  setValue(value: number) {
    this.value = value;
  }
  stopAnimation(callback?: (value: number) => void) {
    callback?.(this.value);
  }
  interpolate() {
    return 0;
  }
}
let handlers: PanResponderCallbacks;
let progress: Value;
let back: () => boolean;
const activate = jest.fn();
const deactivate = jest.fn();
jest.unstable_mockModule('../../shared/rewind-ui/native/wakeLock', () => ({
  default: {activate, deactivate},
}));
const View = ({children}: React.PropsWithChildren) => React.createElement('View', {}, children);
jest.unstable_mockModule('react-native', () => ({
  Animated: {
    View,
    subtract: (first: number, second: number) => first - second,
    timing: (value: Value, {toValue}: {toValue: number}) => ({
      start(done: (state: {finished: boolean}) => void) {
        value.setValue(toValue);
        done({finished: true});
      },
    }),
  },
  View,
  StyleSheet: {create: <T,>(styles: T) => styles},
  useAnimatedValue: (initial: number) => {
    const [value] = useState(() => new Value(initial));
    progress = value;
    return value;
  },
  useWindowDimensions: () => ({height: 800, width: 400}),
  PanResponder: {
    create(value: PanResponderCallbacks) {
      handlers = value;
      return {panHandlers: {}};
    },
  },
  Easing: {out: jest.fn(), cubic: jest.fn()},
  BackHandler: {
    addEventListener: (_: string, callback: () => boolean) => {
      back = callback;
      return {remove() {}};
    },
  },
}));
const {default: Sheet} = await import('./PlayerSheet');
const event = {} as GestureResponderEvent;
const gesture = (dy: number, vy = 0, dx = 0) => ({dy, vy, dx}) as PanResponderGestureState;

test('播放器随可见性保持亮屏，进入评论或卸载时释放窗口标记', async () => {
  const sheet = (expanded: boolean) => (
    <Sheet
      expanded={expanded}
      bottomInset={0}
      showMini
      onOpen={jest.fn()}
      onClose={jest.fn()}
      onBack={jest.fn()}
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
  await act(async () => tree.update(sheet(false)));
  expect(deactivate).toHaveBeenCalledTimes(1);
  await act(async () => tree.update(sheet(true)));
  expect(activate).toHaveBeenCalledTimes(2);
  await act(async () => tree.unmount());
  expect(deactivate).toHaveBeenCalledTimes(2);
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
        {() => <View />}
      </Sheet>
    );
  }
  let tree!: renderer.ReactTestRenderer;
  await act(async () => {
    tree = renderer.create(<Surface />);
  });
  expect(handlers.onMoveShouldSetPanResponderCapture?.(event, gesture(-10, 0, 30))).toBe(false);
  expect(handlers.onMoveShouldSetPanResponderCapture?.(event, gesture(-12))).toBe(true);
  await act(async () => {
    handlers.onPanResponderGrant?.(event, gesture(-12));
  });
  handlers.onPanResponderMove?.(event, gesture(-350));
  expect(progress.value).toBe(0.5);
  handlers.onPanResponderMove?.(event, gesture(-50));
  expect(progress.value).toBeCloseTo(0.0714, 3);
  await act(async () => {
    handlers.onPanResponderRelease?.(event, gesture(-50));
  });
  expect(progress.value).toBe(0);
  expect(onOpen).not.toHaveBeenCalled();
  await act(async () => {
    handlers.onPanResponderGrant?.(event, gesture(-12));
    handlers.onPanResponderRelease?.(event, gesture(-350));
  });
  expect(onOpen).toHaveBeenCalledTimes(1);
  expect(progress.value).toBe(1);
  await act(async () => {
    handlers.onPanResponderGrant?.(event, gesture(8));
    handlers.onPanResponderMove?.(event, gesture(350));
    expect(progress.value).toBe(0.5);
    handlers.onPanResponderMove?.(event, gesture(1));
    handlers.onPanResponderRelease?.(event, gesture(1));
  });
  expect(progress.value).toBe(1);
  expect(onClose).not.toHaveBeenCalled();
  progress.setValue(0.8);
  await act(async () => {
    handlers.onPanResponderGrant?.(event, gesture(12));
  });
  handlers.onPanResponderMove?.(event, gesture(140));
  expect(progress.value).toBeCloseTo(0.6);
  await act(async () => {
    handlers.onPanResponderTerminate?.(event, gesture(140));
  });
  expect(progress.value).toBe(1);
  expect(onClose).not.toHaveBeenCalled();
  back();
  expect(onBack).toHaveBeenCalledTimes(1);
  await act(async () => tree.unmount());
});

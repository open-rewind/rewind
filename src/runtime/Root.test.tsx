// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {expect, jest, test} from '@jest/globals';
import React from 'react';
import renderer, {act} from 'react-test-renderer';

Object.assign(globalThis, {IS_REACT_ACT_ENVIRONMENT: true});

const createRuntime = jest.fn();
jest.unstable_mockModule('./application', () => ({createRuntime}));
jest.unstable_mockModule('../host/rewind/src/App', () => ({default: () => null}));
jest.unstable_mockModule('react-native-gesture-handler', () => ({
  GestureHandlerRootView: 'GestureHandlerRootView',
}));
jest.unstable_mockModule('react-native-safe-area-context', () => ({
  SafeAreaProvider: 'SafeAreaProvider',
  SafeAreaView: 'SafeAreaView',
}));
jest.unstable_mockModule('react-native', () => ({
  ActivityIndicator: 'ActivityIndicator',
  Linking: {
    addEventListener: () => ({remove() {}}),
    getInitialURL: async () => null,
  },
  Pressable: 'Pressable',
  ScrollView: 'ScrollView',
  Text: 'Text',
  View: 'View',
}));
const {default: Root} = await import('./Root');

test('Android 重建界面时，新运行时等旧运行时释放进程内绑定', async () => {
  let finishDisposal!: () => void;
  const disposal = new Promise<void>((resolve) => {
    finishDisposal = resolve;
  });
  const previous = {start: jest.fn(async () => {}), dispose: jest.fn(() => disposal)};
  const current = {start: jest.fn(async () => {}), dispose: jest.fn(async () => {})};
  createRuntime.mockReturnValueOnce(previous).mockReturnValueOnce(current);
  let first!: renderer.ReactTestRenderer;
  let second!: renderer.ReactTestRenderer;
  await act(async () => {
    first = renderer.create(<Root />);
  });
  expect(previous.start).toHaveBeenCalledTimes(1);
  await act(async () => {
    first.unmount();
    second = renderer.create(<Root />);
  });
  expect(previous.dispose).toHaveBeenCalledTimes(1);
  expect(current.start).not.toHaveBeenCalled();
  await act(async () => finishDisposal());
  expect(current.start).toHaveBeenCalledTimes(1);
  await act(async () => second.unmount());
  expect(current.dispose).toHaveBeenCalledTimes(1);
});

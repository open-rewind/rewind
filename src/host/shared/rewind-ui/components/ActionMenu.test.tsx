// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {expect, jest, test} from '@jest/globals';
import React from 'react';
import renderer, {act} from 'react-test-renderer';
import type {AlertButton} from 'react-native';
import locales from '../locales/zh_CN';

Object.assign(globalThis, {IS_REACT_ACT_ENVIRONMENT: true});
const Container = ({children}: React.PropsWithChildren) =>
  React.createElement('View', {}, children);
const Modal = ({visible, children}: React.PropsWithChildren<{visible: boolean}>) =>
  visible ? children : null;
const alert = jest.fn<(title: string, message?: string, buttons?: AlertButton[]) => void>();
const keyboard = {
  isVisible: jest.fn(() => false),
  addListener: jest.fn<(_event: string, onHide: () => void) => {remove(): void}>(),
  dismiss: jest.fn(),
};
jest.unstable_mockModule('react-native', () => ({
  Alert: {alert},
  findNodeHandle: () => null,
  Keyboard: keyboard,
  Modal,
  Pressable: Container,
  ScrollView: Container,
  StyleSheet: {create: <T,>(value: T) => value},
  Text: Container,
  useColorScheme: () => 'light',
}));
jest.unstable_mockModule('react-native-safe-area-context', () => ({
  SafeAreaProvider: Container,
  SafeAreaView: Container,
}));
jest.unstable_mockModule('../locales/index', () => ({default: locales}));
jest.unstable_mockModule('../native/info', () => ({device: {setModalAppearance: jest.fn()}}));
jest.unstable_mockModule('./Icon', () => ({default: Container}));
const {default: ActionMenu} = await import('./ActionMenu');

test('菜单关闭后由确认按钮执行危险操作', async () => {
  const run = jest.fn();
  let view!: renderer.ReactTestRenderer;
  await act(async () => {
    view = renderer.create(
      <ActionMenu
        label="更多"
        actions={[
          {title: '放大字号', icon: 'format-font-size-increase', disabled: true, run: jest.fn()},
          {title: '删除', icon: 'delete', confirmation: '删除此项目？', run},
        ]}
      >
        <Container />
      </ActionMenu>,
    );
  });
  try {
    const press = (label: string) =>
      view.root
        .findAllByType(Container)
        .find((node) => node.props.accessibilityLabel === label)!
        .props.onPress();
    await act(async () => press('更多'));
    expect(view.root.findByType(Modal).props.visible).toBe(true);
    const disabled = view.root
      .findAllByType(Container)
      .find((node) => node.props.accessibilityLabel === '放大字号')!;
    expect(disabled.props.disabled).toBe(true);
    expect(disabled.props.accessibilityState.disabled).toBe(true);
    await act(async () => press('删除'));
    expect(view.root.findByType(Modal).props.visible).toBe(false);
    expect(run).not.toHaveBeenCalled();
    const [title, , buttons] = alert.mock.calls[0];
    expect(title).toBe('删除此项目？');
    expect(buttons?.[0].style).toBe('cancel');
    buttons?.[1].onPress?.();
    expect(run).toHaveBeenCalledTimes(1);
  } finally {
    await act(async () => view.unmount());
  }
});

test('键盘收起事件到达后才打开菜单', async () => {
  const remove = jest.fn();
  keyboard.isVisible.mockReturnValueOnce(true);
  keyboard.addListener.mockReturnValueOnce({remove});
  let view!: renderer.ReactTestRenderer;
  await act(async () => {
    view = renderer.create(
      <ActionMenu label="搜索范围" actions={[]}>
        <Container />
      </ActionMenu>,
    );
  });
  try {
    const trigger = view.root
      .findAllByType(Container)
      .find((node) => node.props.accessibilityLabel === '搜索范围')!;
    await act(async () => trigger.props.onPress());
    expect(keyboard.dismiss).toHaveBeenCalledTimes(1);
    expect(view.root.findByType(Modal).props.visible).toBe(false);
    const [event, onHide] = keyboard.addListener.mock.calls[0];
    expect(event).toBe('keyboardDidHide');
    await act(async () => onHide());
    expect(view.root.findByType(Modal).props.visible).toBe(true);
    expect(remove).toHaveBeenCalledTimes(1);
  } finally {
    await act(async () => view.unmount());
  }
});

// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useSyncExternalStore} from 'react';
import {DeviceEventEmitter, Pressable, Text, View} from 'react-native';
import {PluginView, type Context} from '@openrewind/core';

export const manifest = {
  id: 'test.openrewind.runtime-driver',
  name: '独立界面回归控制',
  version: '1.0.0',
  apiVersion: 3,
} as const;
export const name = manifest.id;
export const inject = ['ui', 'plugins'];
const target = 'test.openrewind.runtime-fixture';

export function apply(ctx: Context) {
  let state = {loads: 0, disposals: 0, responses: 0, operation: '测试等待操作', busy: false};
  const listeners = new Set<() => void>();
  const publish = (next: typeof state) => {
    state = next;
    listeners.forEach((listener) => listener());
  };
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };
  ctx.effect(() => {
    const listener = DeviceEventEmitter.addListener(
      'test.openrewind.lifecycle',
      (event: string) => {
        publish({
          ...state,
          loads: state.loads + Number(event === 'load'),
          disposals: state.disposals + Number(event === 'dispose'),
          responses: state.responses + Number(event === 'response'),
        });
      },
    );
    return () => listener.remove();
  });
  async function run(operation: string, action: () => void | Promise<void>) {
    publish({...state, busy: true, operation: '测试操作进行中'});
    try {
      await action();
      publish({...state, busy: false, operation});
    } catch (error) {
      publish({...state, busy: false, operation: '测试错误 ' + String(error)});
    }
  }
  function Driver() {
    const value = useSyncExternalStore(subscribe, () => state);
    useSyncExternalStore(
      (listener) => ctx.ui.subscribe(listener),
      () => ctx.ui.getRevision(),
    );
    const entries = ctx.ui.entries('test.runtime-slot');
    const buttons: {label: string; run(): void}[] = [
      {label: '测试打开页面', run: () => ctx.ui.navigate('test.runtime-fixture')},
      {
        label: '测试发送事件',
        run: () => void run('测试发送完成', () => DeviceEventEmitter.emit('test.openrewind.ping')),
      },
      {
        label: '测试停用插件',
        run: () => void run('测试停用完成', () => ctx.plugins.setEnabled(target, false)),
      },
      {
        label: '测试启用插件',
        run: () => void run('测试启用完成', () => ctx.plugins.setEnabled(target, true)),
      },
      {
        label: '测试卸载插件',
        run: () => void run('测试卸载完成', () => ctx.plugins.uninstall(target)),
      },
      {
        label: '测试重置记录',
        run: () =>
          void run('测试已重置', async () => {
            await ctx.plugins.uninstall(target);
            publish({...state, loads: 0, disposals: 0, responses: 0});
          }),
      },
      {
        label: '测试停用布局',
        run: () =>
          void run('测试布局已停用', () => ctx.plugins.setEnabled('org.openrewind.rewind', false)),
      },
      {
        label: '测试停用界面服务',
        run: () =>
          void run('测试界面服务已停用', () => ctx.plugins.setEnabled('org.openrewind.ui', false)),
      },
      {
        label: '测试卸载控制插件',
        run: () => void run('测试控制已卸载', () => ctx.plugins.uninstall(manifest.id)),
      },
    ];
    const labels = [
      `测试运行次数 ${value.loads}`,
      `测试卸载次数 ${value.disposals}`,
      `测试事件响应 ${value.responses}`,
      `测试贡献数量 ${entries.length}`,
      `测试页面数量 ${ctx.ui.pages().filter((page) => page.id === 'test.runtime-fixture').length}`,
      value.operation,
    ];
    return (
      <View style={{padding: 16, gap: 6}}>
        {labels.map((label) => (
          <Text key={label} accessibilityLabel={label}>
            {label}
          </Text>
        ))}
        <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 6}}>
          {buttons.map(({label, run: press}) => (
            <Pressable
              key={label}
              accessibilityRole="button"
              accessibilityLabel={label}
              disabled={value.busy}
              onPress={press}
              style={{width: '48%', paddingVertical: 10}}
            >
              <Text>{label}</Text>
            </Pressable>
          ))}
        </View>
        {entries.map((entry) => (
          <PluginView key={entry.id} entry={entry} />
        ))}
      </View>
    );
  }
  ctx.ui.declareSlot('test.runtime-slot');
  ctx.ui.registerPage({
    id: 'test.runtime-driver',
    title: '测试控制',
    order: -100,
    component: Driver,
  });
  ctx.ui.navigate('test.runtime-driver');
}

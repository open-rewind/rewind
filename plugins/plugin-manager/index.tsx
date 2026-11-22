// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useState, useSyncExternalStore} from 'react';
import {ActivityIndicator, Pressable, ScrollView, Text, TextInput, View} from 'react-native';
import type {Context, PluginStatus, PluginManifest} from '@openrewind/core';

export const manifest = {
  id: 'org.openrewind.plugin-manager',
  name: '插件管理',
  version: '1.0.0',
  apiVersion: 3,
} as const;
export const name = manifest.id;
export const inject = ['ui', 'plugins'];

function PluginRow({ctx, record}: {ctx: Context; record: PluginStatus}) {
  const [config, setConfig] = useState<string>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setError(undefined);
    try {
      await task();
    } catch (reason) {
      setError(String(reason));
    } finally {
      setBusy(false);
    }
  };
  const labels = {active: '运行中', waiting: '等待依赖', disabled: '已停用', failed: '启动失败'};
  return (
    <View style={{paddingVertical: 16, gap: 8, borderBottomWidth: 1, borderColor: '#303036'}}>
      <Text style={{fontSize: 17, color: '#fff'}}>{record.manifest.name}</Text>
      <Text style={{color: '#aaa'}}>
        {record.manifest.version} · {labels[record.state]}
      </Text>
      <View style={{flexDirection: 'row', gap: 20}}>
        <Pressable
          disabled={busy}
          onPress={() =>
            void run(() => ctx.plugins.setEnabled(record.manifest.id, !record.enabled))
          }
        >
          <Text style={{paddingVertical: 10, color: '#c1adeb'}}>
            {record.enabled ? '停用' : '启用'}
          </Text>
        </Pressable>
        <Pressable
          disabled={busy}
          onPress={() =>
            setConfig(config === undefined ? JSON.stringify(record.config, null, 2) : undefined)
          }
        >
          <Text style={{paddingVertical: 10, color: '#c1adeb'}}>配置</Text>
        </Pressable>
        <Pressable
          disabled={busy}
          onPress={() => void run(() => ctx.plugins.uninstall(record.manifest.id))}
        >
          <Text style={{paddingVertical: 10, color: '#ef9393'}}>卸载</Text>
        </Pressable>
      </View>
      {config !== undefined && (
        <View>
          <TextInput
            accessibilityLabel="插件配置 JSON"
            multiline
            value={config}
            onChangeText={setConfig}
            style={{
              minHeight: 80,
              fontFamily: 'monospace',
              color: '#fff',
              borderWidth: 1,
              borderColor: '#444',
              padding: 10,
            }}
          />
          <Pressable
            disabled={busy}
            onPress={() =>
              void run(async () => {
                const value: unknown = JSON.parse(config);
                if (typeof value !== 'object' || value === null || Array.isArray(value))
                  throw new Error('配置必须是 JSON 对象');
                await ctx.plugins.setConfig(record.manifest.id, value as Record<string, unknown>);
                setConfig(undefined);
              })
            }
          >
            <Text style={{paddingVertical: 12, color: '#c1adeb'}}>保存配置</Text>
          </Pressable>
        </View>
      )}
      {(error || record.error) && (
        <Text selectable style={{color: '#ef9393'}}>
          {error || record.error}
        </Text>
      )}
      {busy && <ActivityIndicator />}
    </View>
  );
}
function Manager({ctx}: {ctx: Context}) {
  const records = useSyncExternalStore(ctx.plugins.subscribe, ctx.plugins.snapshot);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [catalog, setCatalog] = useState<readonly PluginManifest[]>();
  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    try {
      await task();
      setError(undefined);
    } catch (reason) {
      setError(String(reason));
    } finally {
      setBusy(false);
    }
  };
  return (
    <ScrollView style={{backgroundColor: '#080808'}} contentContainerStyle={{padding: 20}}>
      <Pressable disabled={busy} onPress={() => void run(ctx.plugins.install)}>
        <Text style={{paddingVertical: 12, fontSize: 16, color: '#c1adeb'}}>安装插件</Text>
      </Pressable>
      <Pressable
        disabled={busy}
        onPress={() =>
          void run(async () => setCatalog(catalog ? undefined : await ctx.plugins.catalog()))
        }
      >
        <Text style={{paddingVertical: 12, fontSize: 16, color: '#c1adeb'}}>内置插件</Text>
      </Pressable>
      {catalog?.map((entry) => (
        <View
          key={entry.id}
          style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}
        >
          <Text style={{color: '#fff'}}>{entry.name}</Text>
          <Pressable
            disabled={busy}
            onPress={() => void run(() => ctx.plugins.installBundled(entry.id))}
          >
            <Text style={{padding: 12, color: '#c1adeb'}}>
              {records.some(({manifest}) => manifest.id === entry.id) ? '重新安装' : '安装'}
            </Text>
          </Pressable>
        </View>
      ))}
      {error && (
        <Text selectable style={{color: '#ef9393'}}>
          {error}
        </Text>
      )}
      {records.map((record) => (
        <PluginRow key={record.manifest.id + record.manifest.version} ctx={ctx} record={record} />
      ))}
    </ScrollView>
  );
}
export function apply(ctx: Context) {
  ctx.ui.registerPage({
    id: 'plugins',
    title: '插件',
    location: 'settings',
    order: 100,
    component: Manager,
  });
}

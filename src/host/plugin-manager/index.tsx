// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useState, useSyncExternalStore} from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type {Context, PluginStatus, PluginManifest} from '@openrewind/core';
import Icon from '../shared/rewind-ui/components/Icon';
import locales from '../shared/rewind-ui/locales';
import {palette} from '../shared/rewind-ui/theme/constants';
import {errorMessage} from '../shared/rewind-ui/utils/types';

export const name = 'org.openrewind.plugin-manager';
export const inject = ['ui', 'plugins'];

const statusLabels = {
  active: '运行中',
  waiting: '等待依赖',
  disabled: '已停用',
  failed: '启动失败',
};

function useOperation() {
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setError(undefined);
    try {
      await task();
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  };
  return {error, busy, run};
}

function Action({
  label,
  accessibilityLabel,
  onPress,
  disabled,
  primary,
  destructive,
  expanded,
}: {
  label: string;
  accessibilityLabel?: string;
  onPress(): void;
  disabled?: boolean;
  primary?: boolean;
  destructive?: boolean;
  expanded?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{disabled, expanded}}
      disabled={disabled}
      onPress={onPress}
      style={({pressed}) => [
        styles.action,
        primary && styles.primary,
        (pressed || disabled) && styles.dimmed,
      ]}
    >
      <Text
        style={[styles.actionLabel, primary && styles.primaryLabel, destructive && styles.danger]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function PluginRow({ctx, record}: {ctx: Context; record: PluginStatus}) {
  const [config, setConfig] = useState<string>();
  const {error, busy, run} = useOperation();
  const {id, name, version} = record.manifest;
  const toggleLabel = record.enabled ? '停用' : '启用';
  const uninstall = () =>
    Alert.alert(`卸载「${name}」？`, undefined, [
      {text: locales.CANCEL, style: 'cancel'},
      {
        text: '卸载',
        style: 'destructive',
        onPress: () => void run(() => ctx.plugins.uninstall(id)),
      },
    ]);

  return (
    <View style={styles.card}>
      <View style={styles.identity}>
        <Text style={styles.title}>{name}</Text>
        <Text style={styles.secondary}>
          {version} ·{' '}
          <Text
            style={
              record.state === 'active'
                ? styles.accent
                : record.state === 'failed'
                  ? styles.danger
                  : undefined
            }
          >
            {statusLabels[record.state]}
          </Text>
        </Text>
      </View>
      <View style={styles.actions}>
        <Action
          label={toggleLabel}
          accessibilityLabel={`${toggleLabel} ${name}`}
          disabled={busy}
          onPress={() => void run(() => ctx.plugins.setEnabled(id, !record.enabled))}
        />
        <Action
          label="配置"
          accessibilityLabel={`配置 ${name}`}
          expanded={config !== undefined}
          disabled={busy}
          onPress={() =>
            setConfig(config === undefined ? JSON.stringify(record.config, null, 2) : undefined)
          }
        />
        <Action
          label="卸载"
          accessibilityLabel={`卸载 ${name}`}
          destructive
          disabled={busy}
          onPress={uninstall}
        />
        {busy && <ActivityIndicator color={palette.accent} accessibilityLabel="处理中" />}
      </View>
      {config !== undefined && (
        <View style={styles.config}>
          <TextInput
            accessibilityLabel="插件配置 JSON"
            multiline
            autoCorrect={false}
            autoCapitalize="none"
            editable={!busy}
            selectionColor={palette.accent}
            value={config}
            onChangeText={setConfig}
            style={styles.code}
          />
          <View style={styles.actions}>
            <Action
              label="保存配置"
              primary
              disabled={busy}
              onPress={() =>
                void run(async () => {
                  const value: unknown = JSON.parse(config);
                  if (typeof value !== 'object' || value === null || Array.isArray(value))
                    throw new Error('配置必须是 JSON 对象');
                  await ctx.plugins.setConfig(id, value as Record<string, unknown>);
                  setConfig(undefined);
                })
              }
            />
          </View>
        </View>
      )}
      {(error || record.error) && (
        <Text accessibilityRole="alert" selectable style={styles.danger}>
          {error || record.error}
        </Text>
      )}
    </View>
  );
}

function Manager({ctx}: {ctx: Context}) {
  const records = useSyncExternalStore(ctx.plugins.subscribe, ctx.plugins.snapshot);
  const [catalog, setCatalog] = useState<readonly PluginManifest[]>();
  const {error, busy, run} = useOperation();
  const installed = new Set(records.map(({manifest}) => manifest.id));

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.page}>
      <View style={styles.actions}>
        <Action
          label="安装插件"
          primary
          disabled={busy}
          onPress={() => void run(ctx.plugins.install)}
        />
        {busy && <ActivityIndicator color={palette.accent} accessibilityLabel="处理中" />}
      </View>
      <View style={styles.catalog}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="内置插件"
          accessibilityState={{expanded: catalog !== undefined, disabled: busy}}
          disabled={busy}
          onPress={() => {
            if (catalog !== undefined) setCatalog(undefined);
            else void run(async () => setCatalog(await ctx.plugins.catalog()));
          }}
          style={({pressed}) => [styles.catalogHeading, pressed && styles.dimmed]}
        >
          <Text style={styles.title}>内置插件</Text>
          <Icon
            name={catalog === undefined ? 'chevron-right' : 'chevron-down'}
            color={palette.secondaryText}
            size={20}
            importantForAccessibility="no-hide-descendants"
          />
        </Pressable>
        {catalog?.map((entry) => {
          const label = installed.has(entry.id) ? '重新安装' : '安装';
          return (
            <View key={entry.id} style={styles.catalogRow}>
              <View style={styles.identity}>
                <Text style={styles.title}>{entry.name}</Text>
                <Text style={styles.secondary}>{entry.version}</Text>
              </View>
              <Action
                label={label}
                accessibilityLabel={`${label} ${entry.name}`}
                disabled={busy}
                onPress={() => void run(() => ctx.plugins.installBundled(entry.id))}
              />
            </View>
          );
        })}
        {catalog?.length === 0 && <Text style={styles.secondary}>暂无内置插件</Text>}
      </View>
      {error && (
        <Text accessibilityRole="alert" selectable style={styles.danger}>
          {error}
        </Text>
      )}
      <View style={styles.installed}>
        <Text accessibilityRole="header" style={styles.sectionHeading}>
          已安装
        </Text>
        {records.map((record) => (
          <PluginRow key={record.manifest.id + record.manifest.version} ctx={ctx} record={record} />
        ))}
        {!records.length && <Text style={styles.secondary}>暂无已安装插件</Text>}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: {padding: 20, gap: 16},
  installed: {gap: 10},
  sectionHeading: {fontSize: 14, fontWeight: '600', color: palette.secondaryText},
  card: {padding: 16, gap: 12, borderRadius: 16, backgroundColor: palette.surface},
  catalog: {paddingHorizontal: 16, borderRadius: 16, backgroundColor: palette.surface},
  catalogHeading: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  catalogRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
  },
  identity: {flex: 1, gap: 4},
  title: {color: palette.text, fontSize: 16, fontWeight: '600'},
  secondary: {color: palette.secondaryText, fontSize: 13},
  accent: {color: palette.accent},
  danger: {color: palette.danger},
  actions: {flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8},
  action: {
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 8,
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: palette.elevated,
  },
  actionLabel: {color: palette.text, fontWeight: '600', textAlign: 'center'},
  primary: {backgroundColor: palette.accent, minHeight: 48},
  primaryLabel: {color: palette.onAccent},
  dimmed: {opacity: 0.6},
  config: {gap: 8},
  code: {
    minHeight: 96,
    maxHeight: 300,
    textAlignVertical: 'top',
    fontFamily: 'monospace',
    color: palette.text,
    backgroundColor: palette.background,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    padding: 12,
  },
});

export function apply(ctx: Context) {
  ctx.ui.registerPage({
    id: 'plugins',
    title: locales.MANAGE_PLUGINS,
    location: 'settings',
    order: 100,
    component: Manager,
  });
}

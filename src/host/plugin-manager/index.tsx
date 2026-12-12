// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {themedStyles, useDisplayColors} from '../shared/rewind-ui/theme/useDisplayColors';
import {useCallback, useEffect, useState, useSyncExternalStore} from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import type {Context, PluginStatus, PluginManifest} from '@openrewind/core';
import Icon from '../shared/rewind-ui/components/Icon';
import EmptyState from '../shared/rewind-ui/components/EmptyState';
import PageContainer from '../shared/rewind-ui/components/PageContainer';
import locales from '../shared/rewind-ui/locales';
import {errorMessage} from '../shared/rewind-ui/utils/types';
import type {MusicSource} from '@openrewind/music';
import SourceMark from '../shared/catalog-ui/SourceMark';
import {sourceIds} from '../shared/catalog-ui/services/sourceIds';
import ScopeChips from '../shared/rewind-ui/components/ScopeChips';
import {LargeHeading} from '../shared/rewind-ui/components/CollapsingHeader';

export const name = 'org.openrewind.plugin-manager';
export const inject = ['ui', 'plugins', 'rewindUi', 'sources', 'backends'];
const sourcePlugins = new Set<string>(Object.values(sourceIds));
const midi = 'org.openrewind.midi-engine';
const tabs = [
  {id: 'sources', name: '音源'},
  {id: 'backends', name: '播放后端'},
  {id: 'extensions', name: '社区扩展'},
] as const;

function SourceIdentity({
  ctx,
  source,
  version,
}: {
  ctx: Context;
  source: MusicSource;
  version?: string;
}) {
  const themeColors = useDisplayColors();
  const styles = resolveStyles(themeColors);

  return (
    <Pressable
      accessibilityRole="button"
      style={styles.identity}
      onPress={() =>
        source.id === sourceIds.local
          ? ctx.rewindUi.navigate('LocalMusic')
          : ctx.rewindUi.navigate('MusicSource', {sourceId: source.id})
      }
    >
      <Text style={styles.title}>{source.name}</Text>
      <Text style={styles.secondary}>{[version, '运行中'].filter(Boolean).join(' · ')}</Text>
    </Pressable>
  );
}

const statusLabels = {
  active: '运行中',
  waiting: '等待依赖',
  disabled: '已停用',
  failed: '启动失败',
};

function useOperation() {
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const run = useCallback(async (task: () => Promise<void>) => {
    setBusy(true);
    setError(undefined);
    try {
      await task();
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  }, []);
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
  const themeColors = useDisplayColors();
  const styles = resolveStyles(themeColors);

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

function PluginRow({
  ctx,
  record,
  source,
}: {
  ctx: Context;
  record: PluginStatus;
  source?: MusicSource;
}) {
  const themeColors = useDisplayColors();
  const styles = resolveStyles(themeColors);

  const colors = themeColors;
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
      <View style={styles.sourceRow}>
        <View style={[styles.emblem, {backgroundColor: colors.elevated}]}>
          {id === midi ? (
            <Icon name="piano" size={25} color={colors.accent} />
          ) : (
            <SourceMark id={id} name={name} size={25} />
          )}
        </View>
        {source ? (
          <SourceIdentity ctx={ctx} source={source} version={version} />
        ) : (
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
        )}
        <Switch
          accessibilityLabel={`${toggleLabel} ${name}`}
          disabled={busy}
          value={record.enabled}
          trackColor={{true: colors.accent, false: colors.border}}
          onValueChange={(enabled) => void run(() => ctx.plugins.setEnabled(id, enabled))}
        />
      </View>
      <View style={styles.actions}>
        <Action
          label={config === undefined ? '管理' : '收起'}
          accessibilityLabel={`管理 ${name}`}
          expanded={config !== undefined}
          disabled={busy}
          onPress={() =>
            setConfig(config === undefined ? JSON.stringify(record.config, null, 2) : undefined)
          }
        />
        {busy && <ActivityIndicator color={themeColors.accent} accessibilityLabel="处理中" />}
      </View>
      {config !== undefined && (
        <View style={styles.config}>
          <TextInput
            accessibilityLabel="插件配置 JSON"
            multiline
            autoCorrect={false}
            autoCapitalize="none"
            editable={!busy}
            selectionColor={themeColors.accent}
            value={config}
            onChangeText={setConfig}
            style={styles.code}
          />
          <View style={styles.actions}>
            <Action
              label="卸载"
              accessibilityLabel={`卸载 ${name}`}
              destructive
              disabled={busy}
              onPress={uninstall}
            />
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

function Manager({ctx, params}: {ctx: Context; params?: unknown}) {
  const themeColors = useDisplayColors();
  const styles = resolveStyles(themeColors);

  const colors = themeColors;
  const manageBackends = (params as {tab?: string} | undefined)?.tab === 'backends';
  const [tab, setTab] = useState<(typeof tabs)[number]['id']>(
    manageBackends ? 'backends' : 'sources',
  );
  const records = useSyncExternalStore(ctx.plugins.subscribe, ctx.plugins.snapshot);
  const sources = useSyncExternalStore(
    (notify) => ctx.sources.subscribe(notify),
    () => ctx.sources.list(),
  );
  const backends = useSyncExternalStore(
    (notify) => ctx.backends.subscribe(notify),
    () => ctx.backends.list(),
  );
  useSyncExternalStore(
    (notify) => ctx.ui.subscribe(notify),
    () => ctx.ui.getRevision(),
  );
  const [catalog, setCatalog] = useState<readonly PluginManifest[]>();
  const [scrolled, setScrolled] = useState(false);
  const {error, busy, run} = useOperation();
  const openCatalog = useCallback(
    () => run(async () => setCatalog(await ctx.plugins.catalog())),
    [ctx, run],
  );
  useEffect(() => {
    if (manageBackends) void openCatalog();
  }, [manageBackends, openCatalog]);
  const installed = new Set(records.map(({manifest}) => manifest.id));
  const kind = (id: string) =>
    sourcePlugins.has(id) || sources.some((source) => source.id === id)
      ? 'sources'
      : id === midi || backends.some((backend) => backend.id === id)
        ? 'backends'
        : 'extensions';
  const filtered = records.filter(({manifest}) => kind(manifest.id) === tab);

  return (
    <PageContainer
      title={scrolled ? locales.SOURCES_AND_PLUGINS : ''}
      goBack={() => void ctx.ui.back()}
      headerStyle={{borderBottomWidth: scrolled ? StyleSheet.hairlineWidth : 0}}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.page}
        onScroll={({nativeEvent}) => {
          const next = nativeEvent.contentOffset.y > 48;
          if (next !== scrolled) setScrolled(next);
        }}
        scrollEventThrottle={32}
      >
        <LargeHeading
          title={locales.SOURCES_AND_PLUGINS}
          actions={
            <Action
              label="安装插件"
              primary
              disabled={busy}
              onPress={() => void run(ctx.plugins.install)}
            />
          }
        />
        <ScopeChips items={tabs} selected={tab} onChange={setTab} label="插件分类" />
        {busy && (
          <View style={styles.busyRow}>
            <ActivityIndicator color={colors.accent} accessibilityLabel="处理中" />
          </View>
        )}
        <View style={styles.catalog}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="内置插件"
            accessibilityState={{expanded: catalog !== undefined, disabled: busy}}
            disabled={busy}
            onPress={() => {
              if (catalog !== undefined) setCatalog(undefined);
              else void openCatalog();
            }}
            style={({pressed}) => [styles.catalogHeading, pressed && styles.dimmed]}
          >
            <Text style={styles.title}>内置插件</Text>
            <Icon
              name={catalog === undefined ? 'chevron-right' : 'chevron-down'}
              color={themeColors.secondaryText}
              size={20}
              importantForAccessibility="no-hide-descendants"
            />
          </Pressable>
          {catalog
            ?.filter((entry) => kind(entry.id) === tab)
            .map((entry) => {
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
          <Text accessibilityRole="alert" selectable style={[styles.danger, styles.inset]}>
            {error}
          </Text>
        )}
        <View style={styles.installed}>
          {tab === 'sources' &&
            sources
              .filter(({id}) => !installed.has(id))
              .map((source) => (
                <View key={source.id} style={[styles.card, styles.sourceRow]}>
                  <View style={[styles.emblem, {backgroundColor: colors.elevated}]}>
                    <SourceMark id={source.id} name={source.name} size={25} />
                  </View>
                  <SourceIdentity ctx={ctx} source={source} />
                </View>
              ))}
          {tab === 'backends' &&
            backends
              .filter(({id}) => !installed.has(id))
              .map((backend) => (
                <View key={backend.id} style={[styles.card, styles.sourceRow]}>
                  <View style={[styles.emblem, {backgroundColor: colors.elevated}]}>
                    <Icon name="speaker" size={22} color={colors.accent} />
                  </View>
                  <View style={styles.identity}>
                    <Text style={styles.title}>{backend.name}</Text>
                    <Text style={styles.secondary}>运行中</Text>
                  </View>
                </View>
              ))}
          {filtered.map((record) => (
            <PluginRow
              key={record.manifest.id + record.manifest.version}
              ctx={ctx}
              record={record}
              source={sources.find(({id}) => id === record.manifest.id)}
            />
          ))}
          {tab === 'extensions' &&
            ctx.ui
              .pages('extension')
              .map((page) => (
                <Action key={page.id} label={page.title} onPress={() => ctx.ui.navigate(page.id)} />
              ))}
          {tab === 'extensions' && !filtered.length && !ctx.ui.pages('extension').length && (
            <EmptyState
              icon="layers-outline"
              title="暂无社区扩展"
              description="点右上角「安装插件」导入已签名的 .orp 插件包。"
            />
          )}
        </View>
      </ScrollView>
    </PageContainer>
  );
}

const resolveStyles = themedStyles((themeColors) =>
  StyleSheet.create({
    page: {paddingTop: 4, paddingBottom: 24, gap: 12},
    inset: {marginHorizontal: 20},
    busyRow: {marginHorizontal: 20, alignItems: 'flex-start'},
    installed: {marginHorizontal: 20, gap: 10},
    card: {padding: 16, gap: 12, borderRadius: 16, backgroundColor: themeColors.bar},
    sourceRow: {flexDirection: 'row', alignItems: 'center', gap: 12},
    emblem: {
      width: 42,
      height: 42,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    catalog: {
      marginHorizontal: 20,
      paddingHorizontal: 16,
      borderRadius: 16,
      backgroundColor: themeColors.bar,
    },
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
      borderColor: themeColors.border,
    },
    identity: {flex: 1, gap: 4},
    title: {color: themeColors.text, fontSize: 16, fontWeight: '600'},
    secondary: {color: themeColors.secondaryText, fontSize: 13},
    accent: {color: themeColors.accent},
    danger: {color: themeColors.danger},
    actions: {flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8},
    action: {
      minHeight: 48,
      paddingHorizontal: 14,
      paddingVertical: 8,
      justifyContent: 'center',
      borderRadius: 10,
      backgroundColor: themeColors.elevated,
    },
    actionLabel: {color: themeColors.text, fontWeight: '600', textAlign: 'center'},
    primary: {
      backgroundColor: themeColors.accent,
      minHeight: 48,
      borderRadius: 999,
      paddingHorizontal: 16,
    },
    primaryLabel: {color: themeColors.onAccent},
    dimmed: {opacity: 0.6},
    config: {gap: 8},
    code: {
      minHeight: 96,
      maxHeight: 300,
      textAlignVertical: 'top',
      fontFamily: 'monospace',
      color: themeColors.text,
      backgroundColor: themeColors.page,
      borderRadius: 10,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: themeColors.border,
      padding: 12,
    },
  }),
);

export function apply(ctx: Context) {
  ctx.ui.registerPage({
    id: 'plugins',
    title: locales.SOURCES_AND_PLUGINS,
    location: 'hidden',
    fullScreen: true,
    order: 100,
    component: Manager,
  });
}

// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import React, {useEffect, useState} from 'react';
import {Alert, Keyboard, ScrollView} from 'react-native';
import {PageContainer, SettingItem} from '../components';
import SongSearchResults from '../features/search/SongSearchResults';
import {
  availableUpdate,
  catalogSources,
  engineCatalog,
  inspectEngine,
  inspectBundled,
  changes,
  discover,
  inspectRemote,
  installSource,
  listSources,
  selectRole,
  pickSource,
  type Candidate,
  type InstalledSource,
} from '../plugins/sources';
import type {RemoteSource} from '../plugins/github';
import dialogs from '../native/dialogs';
import restart from '../native/restart';
import {setEnabled, beginRemoval, removalPlan, unloadExtensions} from '../plugins/removal';
import type {ScreenProps} from '../navigation/types';
import {errorMessage} from '../utils/types';
import SourceAccountPage from '../plugins/SourceAccountPage';
import {openSourcePage, sourcePages} from '../plugins/pages';
import ExtensionPage from '../plugins/runtime/ExtensionPage';

const report = (error: unknown) => Alert.alert('音源操作失败', errorMessage(error));
const roles = {
  source: '音源',
  queue: '队列',
  engine: '播放引擎',
  player: '播放界面',
  playlist: '歌单',
  extension: '页面扩展',
} as const;
export default function Sources({navigation}: ScreenProps<'Sources'>) {
  const [sources, setSources] = useState<InstalledSource[]>([]);
  const [busy, setBusy] = useState(false);
  const [updates, setUpdates] = useState<Record<string, RemoteSource | string>>({});
  useEffect(() => {
    listSources().then(setSources).catch(report);
  }, []);
  useEffect(() => {
    let active = true;
    async function check() {
      setUpdates({});
      for (const source of sources) {
        if (!active) return;
        let result: RemoteSource | string | undefined;
        try {
          result = await availableUpdate(source);
        } catch (error) {
          result = errorMessage(error);
        }
        if (active && result) {
          const update = result;
          setUpdates((previous) => ({...previous, [source.manifest.id]: update}));
        }
      }
    }
    void check();
    return () => {
      active = false;
    };
  }, [sources]);
  async function github() {
    const input = await dialogs.prompt('从 GitHub 安装', '仓库首页或 .ts 文件页', {});
    if (input.action !== 'positive') return null;
    const entries = await discover(input.text);
    let entry = entries[0];
    if (entries.length > 1) {
      const result = await dialogs.showPicker('选择音源', null, {
        items: entries.map((item, index) => ({label: item.name + ' · ' + item.version, index})),
      });
      if (result.action !== 'positive') return null;
      entry = entries[result.selectedItem.index];
    }
    return inspectRemote(entry);
  }
  async function bundled() {
    const catalog = await catalogSources();
    const selection = await dialogs.showPicker('官方目录', null, {
      items: catalog.map((entry, index) => ({label: entry.name + ' · ' + entry.version, index})),
    });
    if (selection.action !== 'positive') return null;
    return inspectBundled(catalog[selection.selectedItem.index].id);
  }
  async function androidEngine() {
    const engines = await engineCatalog();
    if (!engines.length) throw new Error('系统中没有已安装的原生播放引擎');
    const selection = await dialogs.showPicker('Android 播放引擎', null, {
      items: engines.map(({id, name}) => ({label: name, id})),
    });
    if (selection.action !== 'positive') return null;
    return inspectEngine(selection.selectedItem.id);
  }
  async function choose(load: () => Promise<Candidate | null>) {
    if (busy) return;
    setBusy(true);
    try {
      const candidate = await load();
      if (!candidate) return;
      const {manifest, signer} = candidate;
      const approval = await new Promise<boolean>((resolve) =>
        Alert.alert(
          (candidate.migrationOrigin ? '迁移至签名版 · ' : '安装') + manifest.name,
          [
            manifest.id + ' · ' + manifest.version,
            roles[manifest.role || 'source'],
            ...(candidate.systemPermissions
              ? ['读取当前音频', 'Android 权限\n' + candidate.systemPermissions.join('\n')]
              : []),
            ...(candidate.origin ? [candidate.origin] : []),
            ...(candidate.migrationOrigin
              ? ['原来源\n' + candidate.migrationOrigin, '迁移后保留歌单与依赖，账号需要重新授权。']
              : []),
            ...(manifest.role !== 'extension' && manifest.migrationSignerSha256 && !signer
              ? ['允许迁移至公钥 SHA-256\n' + manifest.migrationSignerSha256]
              : []),
            signer
              ? '签名 SHA-256\n' + signer
              : candidate.origin.startsWith('apk:')
                ? 'APK 随附音源'
                : 'TypeScript 单文件',
            '媒体域名\n' + (manifest.permissions.mediaHosts.join('\n') || '无'),
            ...(manifest.permissions.requestHosts?.length
              ? ['请求域名\n' + manifest.permissions.requestHosts.join('\n')]
              : []),
            ...(['mediaHosts', 'requestHosts'] as const).flatMap((key) => {
              if (!candidate.previous) return [];
              const previousHosts: readonly string[] | undefined =
                candidate.previous.permissions[key];
              const added = manifest.permissions[key]?.filter(
                (host) => !previousHosts?.includes(host),
              );
              return added?.length
                ? [
                    (key === 'mediaHosts' ? '新增媒体权限' : '新增请求权限') +
                      '\n' +
                      added.join('\n'),
                  ]
                : [];
            }),
            ...(candidate.commit ? ['提交 ' + candidate.commit] : []),
            ...(manifest.requires?.length ? ['必需插件\n' + manifest.requires.join('\n')] : []),
            ...(manifest.role === 'extension' && manifest.requiresSlots?.length
              ? [
                  '必需插槽\n' +
                    manifest.requiresSlots
                      .map(
                        ({pluginId, pageId, slotId, version = 1}) =>
                          `${pluginId}/${pageId}/${slotId}@${version}`,
                      )
                      .join('\n'),
                ]
              : []),
            ...(
              [
                ['storage', '私有存储'],
                ['references', '保存资源引用'],
                ['session', '账号会话'],
                ['localAudio', '读取设备音乐库'],
              ] as const
            )
              .filter(([key]) => manifest.permissions[key])
              .map(([key, label]) =>
                candidate.previous && !candidate.previous.permissions[key]
                  ? '新增权限 · ' + label
                  : label,
              ),
            ...(candidate.before !== undefined && candidate.after !== undefined
              ? ['源码差异\n' + (changes(candidate.before, candidate.after) || '内容相同')]
              : []),
          ].join('\n\n'),
          [
            {text: '取消', onPress: () => resolve(false)},
            {text: candidate.migrationOrigin ? '确认迁移' : '安装', onPress: () => resolve(true)},
          ],
          {cancelable: true, onDismiss: () => resolve(false)},
        ),
      );
      if (approval) {
        await installSource(candidate.token, Boolean(candidate.migrationOrigin));
        setSources(await listSources());
      }
    } catch (error) {
      report(error);
    } finally {
      setBusy(false);
    }
  }
  async function manage(source: InstalledSource) {
    const {id, name} = source.manifest;
    const role = source.manifest.role || 'source';
    const selection = await dialogs.showPicker(name, null, {
      items: [
        ...(source.enabled && !source.active && role !== 'source' && role !== 'extension'
          ? [{label: '设为当前' + roles[role], action: 'select'}]
          : []),
        {label: source.enabled ? '停用插件' : '启用插件', action: 'toggle'},
        {label: '卸载插件', action: 'remove'},
      ],
    });
    if (selection.action !== 'positive') return;
    if (selection.selectedItem.action === 'select') {
      await selectRole(id);
      setSources(await listSources());
      return;
    }
    if (selection.selectedItem.action === 'toggle') {
      await setEnabled(id, !source.enabled);
      setSources(await listSources());
      return;
    }
    const plan = await removalPlan(id);
    const targets = plan.map((target) => sources.find((s) => s.manifest.id === target)?.manifest);
    const live = plan.length > 0 && targets.every((manifest) => manifest?.role === 'extension');
    const affected = targets.map((manifest, index) => manifest?.name ?? plan[index]);
    Alert.alert(
      live ? '卸载页面扩展' : '卸载并重启应用',
      affected.join('\n') +
        '\n\n' +
        (live
          ? '这些页面扩展的私有数据和关联引用将被删除。'
          : '这些插件的数据、账号会话及歌单和队列中的关联曲目将被删除。'),
      [
        {text: '取消'},
        {
          text: '卸载',
          style: 'destructive',
          onPress: () => {
            if (live) {
              unloadExtensions(id, plan).then(listSources).then(setSources).catch(report);
            } else {
              beginRemoval(id, plan)
                .then(() => restart.restart())
                .catch(report);
            }
          },
        },
      ],
    );
  }
  return (
    <PageContainer title="插件管理" goBack={navigation.canGoBack() ? navigation.goBack : undefined}>
      <ScrollView>
        <SettingItem title="官方目录" onPress={() => choose(bundled)} />
        <SettingItem title={busy ? '正在导入…' : '导入插件'} onPress={() => choose(pickSource)} />
        <SettingItem title="从 GitHub 安装" onPress={() => choose(github)} />
        <SettingItem title="连接 Android 播放引擎" onPress={() => choose(androidEngine)} />
        {sources.map((source) => {
          const {manifest, enabled} = source;
          return (
            <React.Fragment key={manifest.id}>
              <SettingItem
                title={manifest.name}
                subtitle={
                  source.active
                    ? manifest.version + ' · 当前' + roles[manifest.role || 'source']
                    : enabled
                      ? manifest.version
                      : manifest.version + ' · 已停用'
                }
                onPress={() =>
                  enabled &&
                  (!manifest.role || manifest.role === 'source' || manifest.role === 'extension')
                    ? openSourcePage(navigation, sourcePages(manifest)).catch(report)
                    : manage(source).catch(report)
                }
              />
              <SettingItem
                title={'管理' + roles[manifest.role || 'source']}
                onPress={() => manage(source).catch(report)}
              />
              {updates[manifest.id] && (
                <SettingItem
                  title={typeof updates[manifest.id] === 'string' ? '重新检查更新' : '查看更新'}
                  subtitle={
                    typeof updates[manifest.id] === 'string'
                      ? String(updates[manifest.id])
                      : undefined
                  }
                  onPress={() => {
                    const value = updates[manifest.id];
                    if (typeof value === 'string') listSources().then(setSources).catch(report);
                    else choose(() => inspectRemote(value, manifest.id));
                  }}
                />
              )}
            </React.Fragment>
          );
        })}
      </ScrollView>
    </PageContainer>
  );
}

export function SourceSearch({route, navigation}: ScreenProps<'SourceSearch'>) {
  const [text, edit] = useState('');
  const [query, submit] = useState('');
  if (route.params.view === 'custom') {
    return (
      <ExtensionPage
        params={route.params}
        goBack={navigation.goBack}
        open={(params) => navigation.push('SourceSearch', params)}
      />
    );
  }
  if (route.params.view === 'account')
    return (
      <SourceAccountPage
        id={route.params.id}
        title={route.params.name}
        goBack={navigation.goBack}
      />
    );
  return (
    <PageContainer
      title={route.params.name}
      goBack={navigation.goBack}
      forceShowTextInput
      searchText={text}
      onChangeText={edit}
      onSubmitEditing={() => {
        submit(text.trim());
        Keyboard.dismiss();
      }}
    >
      {query || route.params.view === 'library' ? (
        <SongSearchResults api={`plugin:${route.params.id}`} search={query} />
      ) : null}
    </PageContainer>
  );
}

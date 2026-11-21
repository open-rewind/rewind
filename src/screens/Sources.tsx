// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import React, {useEffect, useState} from 'react';
import {Alert, Keyboard, ScrollView} from 'react-native';
import {PageContainer, SettingItem} from '../components';
import SongSearchResults from '../features/search/SongSearchResults';
import {
  availableUpdate,
  catalogSources,
  inspectBundled,
  changes,
  discover,
  inspectRemote,
  installSource,
  listSources,
  pickSource,
  type Candidate,
  type InstalledSource,
} from '../plugins/sources';
import type {RemoteSource} from '../plugins/github';
import dialogs from '../native/dialogs';
import type {ScreenProps} from '../navigation/types';
import {errorMessage} from '../utils/types';

const report = (error: unknown) => Alert.alert('音源操作失败', errorMessage(error));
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
  async function choose(load: () => Promise<Candidate | null>) {
    if (busy) return;
    setBusy(true);
    try {
      const candidate = await load();
      if (!candidate) return;
      const {manifest, signer} = candidate;
      const approval = await new Promise<boolean>((resolve) =>
        Alert.alert(
          '安装' + manifest.name,
          [
            manifest.id + ' · ' + manifest.version,
            ...(candidate.origin ? [candidate.origin] : []),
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
              const added = manifest.permissions[key]?.filter(
                (host) => !candidate.previous?.permissions[key]?.includes(host),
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
            ...(
              [
                ['storage', '私有存储'],
                ['references', '保存资源引用'],
                ['session', '账号会话'],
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
            {text: '安装', onPress: () => resolve(true)},
          ],
          {cancelable: true, onDismiss: () => resolve(false)},
        ),
      );
      if (approval) {
        await installSource(candidate.token);
        setSources(await listSources());
      }
    } catch (error) {
      report(error);
    } finally {
      setBusy(false);
    }
  }
  return (
    <PageContainer title="音源插件" goBack={navigation.goBack}>
      <ScrollView>
        <SettingItem title="官方目录" onPress={() => choose(bundled)} />
        <SettingItem title={busy ? '正在导入…' : '导入音源'} onPress={() => choose(pickSource)} />
        <SettingItem title="从 GitHub 安装" onPress={() => choose(github)} />
        {sources.map(({manifest}) => (
          <React.Fragment key={manifest.id}>
            <SettingItem
              title={manifest.name}
              subtitle={manifest.version}
              onPress={() =>
                navigation.navigate('SourceSearch', {id: manifest.id, name: manifest.name})
              }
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
        ))}
      </ScrollView>
    </PageContainer>
  );
}

export function SourceSearch({route, navigation}: ScreenProps<'SourceSearch'>) {
  const [text, edit] = useState('');
  const [query, submit] = useState('');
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
      {query ? <SongSearchResults api={`plugin:${route.params.id}`} search={query} /> : null}
    </PageContainer>
  );
}

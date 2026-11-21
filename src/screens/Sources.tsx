// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import React, {useEffect, useState} from 'react';
import {Alert, Keyboard, ScrollView} from 'react-native';
import {PageContainer, SettingItem} from '../components';
import SongSearchResults from '../features/search/SongSearchResults';
import {installSource, listSources, pickSource, type InstalledSource} from '../plugins/sources';
import type {ScreenProps} from '../navigation/types';
import {errorMessage} from '../utils/types';

const report = (error: unknown) => Alert.alert('音源操作失败', errorMessage(error));
export default function Sources({navigation}: ScreenProps<'Sources'>) {
  const [sources, setSources] = useState<InstalledSource[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    listSources().then(setSources).catch(report);
  }, []);
  async function choose() {
    if (busy) return;
    setBusy(true);
    try {
      const candidate = await pickSource();
      if (!candidate) return;
      const {manifest, signer} = candidate;
      const approval = await new Promise<boolean>((resolve) =>
        Alert.alert(
          '安装' + manifest.name,
          [
            manifest.id + ' · ' + manifest.version,
            signer ? '签名 SHA-256\n' + signer : '本地 TypeScript 文件',
            '媒体域名\n' + (manifest.permissions.mediaHosts.join('\n') || '无'),
            ...(manifest.permissions.requestHosts?.length
              ? ['请求域名\n' + manifest.permissions.requestHosts.join('\n')]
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
        <SettingItem title={busy ? '正在导入…' : '导入音源'} onPress={choose} />
        {sources.map(({manifest}) => (
          <SettingItem
            key={manifest.id}
            title={manifest.name}
            subtitle={manifest.version}
            onPress={() =>
              navigation.navigate('SourceSearch', {id: manifest.id, name: manifest.name})
            }
          />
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

// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import React, {useContext, useEffect, useRef, useState} from 'react';
import {ActivityIndicator, ScrollView} from 'react-native';
import * as z from 'zod/mini';
import type {
  ExtensionManifest,
  ExtensionPageDeclaration,
  ExtensionView,
} from '../../../packages/plugin-sdk';
import {PageContainer, SettingItem} from '../../components';
import Text from '../../components/Text';
import type {AppRoutes} from '../../navigation/types';
import {errorMessage} from '../../utils/types';
import {ComponentsContext} from '../components';
import {invokeExtension} from '../sources';
import {extensions} from './extensions';

type Params = Extract<AppRoutes['SourceSearch'], {view: 'custom'}>;
const viewSchema = z.strictObject({
  text: z.string().check(z.maxLength(8192)),
  actions: z.optional(
    z
      .array(
        z.strictObject({
          id: z.string(),
          title: z.string().check(z.minLength(1), z.maxLength(64)),
        }),
      )
      .check(z.maxLength(16)),
  ),
});

export default function ExtensionPage({params, goBack}: {params: Params; goBack(): void}) {
  const {sources} = useContext(ComponentsContext);
  const manifest = sources?.find(
    (entry): entry is ExtensionManifest => entry.role === 'extension' && entry.id === params.id,
  );
  const page = manifest?.pages.find(({id}) => id === params.pageId);
  return (
    <PageContainer title={page?.title ?? params.name} goBack={goBack}>
      {manifest && page ? (
        <PageBody
          key={manifest.id + '/' + manifest.version + '/' + page.id}
          manifest={manifest}
          page={page}
        />
      ) : (
        <Text>此页面已撤回</Text>
      )}
    </PageContainer>
  );
}

function PageBody({manifest, page}: {manifest: ExtensionManifest; page: ExtensionPageDeclaration}) {
  const [view, setView] = useState<ExtensionView>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(true);
  const run = useRef<(actionId?: string) => void>(undefined);
  useEffect(() => {
    const scope = extensions.open(manifest);
    let pending = false;
    let active = true;
    run.current = (actionId) => {
      if (pending || !scope.isCurrent()) return;
      pending = true;
      setBusy(true);
      setError(undefined);
      invokeExtension(manifest, page.id, actionId, scope.signal)
        .then((result) => {
          const next = viewSchema.parse(JSON.parse(result));
          const ids = next.actions?.map(({id}) => id) ?? [];
          if (new Set(ids).size !== ids.length || ids.some((id) => !page.actions?.includes(id))) {
            throw new Error('页面返回了重复或未声明的动作');
          }
          if (active && scope.isCurrent()) setView(next);
        })
        .catch((reason: unknown) => {
          if (active && scope.isCurrent()) setError(errorMessage(reason));
        })
        .finally(() => {
          pending = false;
          if (active && scope.isCurrent()) setBusy(false);
        });
    };
    run.current();
    return () => {
      active = false;
      run.current = undefined;
      void scope.close();
    };
  }, [manifest, page]);
  return (
    <ScrollView contentContainerStyle={{paddingHorizontal: 16}}>
      {view && <Text>{view.text}</Text>}
      {busy && <ActivityIndicator />}
      {error && <Text selectable>{error}</Text>}
      {!busy && error && <SettingItem title="重新加载" onPress={() => run.current?.()} />}
      {!busy &&
        view?.actions?.map(({id, title}) => (
          <SettingItem key={id} title={title} onPress={() => run.current?.(id)} />
        ))}
    </ScrollView>
  );
}

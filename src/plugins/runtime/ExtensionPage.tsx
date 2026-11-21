// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import React, {useEffect, useRef, useState, useSyncExternalStore} from 'react';
import {ActivityIndicator, SectionList, View} from 'react-native';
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
import {invokeExtension, invokeSlotAction} from '../sources';
import {extensions, pageSlots, type InstalledSlotAction} from './extensions';
import {parseExtensionView} from './view';

type Params = Extract<AppRoutes['SourceSearch'], {view: 'custom'}>;
const actionResult = z.string().check(z.minLength(1), z.maxLength(8192));

export default function ExtensionPage({
  params,
  goBack,
  open,
}: {
  params: Params;
  goBack(): void;
  open(params: Params): void;
}) {
  useSyncExternalStore(extensions.subscribe, extensions.getRevision);
  const manifest = extensions.manifest(params.id);
  const page = manifest?.pages.find(({id}) => id === params.pageId);
  return (
    <PageContainer title={page?.title ?? params.name} goBack={goBack}>
      {manifest && page ? (
        <PageBody
          key={manifest.id + '/' + manifest.version + '/' + page.id}
          manifest={manifest}
          page={page}
          open={(pageId) => {
            const current = extensions.manifest(params.id);
            if (current !== manifest) return;
            const destination = current.pages.find(({id}) => id === pageId);
            if (destination)
              open({id: current.id, pageId, name: destination.title, view: 'custom'});
          }}
        />
      ) : (
        <Text>此页面已撤回</Text>
      )}
    </PageContainer>
  );
}

function PageBody({
  manifest,
  page,
  open,
}: {
  manifest: ExtensionManifest;
  page: ExtensionPageDeclaration;
  open(pageId: string): void;
}) {
  const [view, setView] = useState<ExtensionView>();
  const [feedback, setFeedback] = useState<{text: string; signal: AbortSignal}>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(true);
  const run = useRef<(action?: string | InstalledSlotAction) => void>(undefined);
  const slotActions = pageSlots(manifest.id, page).flatMap((target) => extensions.actions(target));
  useEffect(() => {
    const scope = extensions.open(manifest);
    let pending = false;
    let active = true;
    run.current = (action) => {
      if (pending || !scope.isCurrent()) return;
      const contributed = typeof action === 'object' ? action : undefined;
      if (contributed?.signal.aborted) return;
      pending = true;
      setBusy(true);
      setError(undefined);
      setFeedback(undefined);
      const cancellation = new AbortController();
      const cancel = () => cancellation.abort();
      scope.signal.addEventListener('abort', cancel);
      contributed?.signal.addEventListener('abort', cancel);
      const call = contributed
        ? invokeSlotAction(
            contributed.manifest,
            contributed.action.id,
            manifest,
            cancellation.signal,
          )
        : invokeExtension(
            manifest,
            page.id,
            typeof action === 'string' ? action : undefined,
            cancellation.signal,
          );
      const acceptsResult = () => active && scope.isCurrent() && !cancellation.signal.aborted;
      call
        .then((result) => {
          if (!acceptsResult()) return;
          if (contributed) {
            setFeedback({text: actionResult.parse(JSON.parse(result)), signal: contributed.signal});
            return;
          }
          setView(parseExtensionView(JSON.parse(result), manifest, page));
        })
        .catch((reason: unknown) => {
          if (acceptsResult()) setError(errorMessage(reason));
        })
        .finally(() => {
          pending = false;
          scope.signal.removeEventListener('abort', cancel);
          contributed?.signal.removeEventListener('abort', cancel);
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
    <SectionList
      contentContainerStyle={{paddingHorizontal: 16}}
      sections={view?.sections?.map(({id, title, links}) => ({key: id, title, data: links})) ?? []}
      keyExtractor={({id}) => id}
      renderSectionHeader={({section}) => (
        <Text accessibilityRole="header" style={{fontSize: 16, marginTop: 12}}>
          {section.title}
        </Text>
      )}
      renderItem={({item}) => (
        <SettingItem title={item.title} showChevron onPress={() => open(item.pageId)} />
      )}
      ListHeaderComponent={
        <View>
          {view && <Text>{view.text}</Text>}
          {busy && <ActivityIndicator />}
          {error && <Text selectable>{error}</Text>}
          {feedback && !feedback.signal.aborted && (
            <Text accessibilityLiveRegion="polite">{feedback.text}</Text>
          )}
          {!busy && error && <SettingItem title="重新加载" onPress={() => run.current?.()} />}
          {!busy &&
            view?.actions?.map(({id, title}) => (
              <SettingItem key={id} title={title} onPress={() => run.current?.(id)} />
            ))}
          {!busy &&
            view &&
            slotActions?.map((entry) => (
              <SettingItem
                key={entry.manifest.id + '/' + entry.action.id}
                title={entry.action.title}
                onPress={() => run.current?.(entry)}
              />
            ))}
        </View>
      }
    />
  );
}

// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useSyncExternalStore} from 'react';
import type {SourceShortcut} from '@openrewind/music/discovery';
import {useOptionalService} from '../../../shared/rewind-ui/useOptionalService';
import {getContext} from '../../../shared/rewind-ui/runtime';
import type {ScreenProps} from '../../../shared/rewind-ui/navigation/types';
import SettingsPage from '../features/settings/SettingsPage';
import locales from '../../../shared/rewind-ui/locales';
import {Group, Row} from '../features/settings/SettingsList';
import {isCatalogAccount} from '../../../shared/catalog-ui/accounts';

const empty = [] as const;
export function useSourceActions(sourceId: string) {
  const ctx = getContext();
  const account = useSyncExternalStore(
    (listener) => ctx.catalogAccounts.subscribe(listener),
    () => ctx.catalogAccounts.get(sourceId),
  );
  const profile = useSyncExternalStore(
    (listener) => account?.subscribe(listener) ?? (() => {}),
    () => account?.snapshot().loginProfile,
  );
  const registry = useOptionalService(ctx, 'discovery');
  const entries = useSyncExternalStore(
    (listener) => registry?.subscribe(listener) ?? (() => {}),
    () => registry?.list() ?? empty,
  );
  useSyncExternalStore(
    (listener) => ctx.ui.subscribe(listener),
    () => ctx.ui.getRevision(),
  );
  const openAccount = account
    ? () =>
        ctx.ui.navigate(
          account.page,
          !profile && isCatalogAccount(account) ? {login: true} : undefined,
        )
    : undefined;
  const shortcuts = entries
    .filter(
      (entry): entry is SourceShortcut =>
        'icon' in entry && entry.sourceId === sourceId && (!entry.requiresAccount || !!account),
    )
    .sort((a, b) => a.order - b.order);
  const pages = ctx.ui.pages('source').filter(({ctx: owner}) => owner.pluginId === sourceId);
  const status = account
    ? profile?.nickname?.trim() || (profile ? locales.SIGNED_IN_ACCOUNT : locales.SIGNED_OUT)
    : undefined;
  return {
    profile,
    status,
    openAccount,
    shortcuts,
    pages,
    hasActions: shortcuts.length + pages.length > 0,
  };
}

export default function MusicSourceScreen({route, navigation}: ScreenProps<'MusicSource'>) {
  const ctx = getContext();
  const {sourceId} = route.params;
  const {profile, status, openAccount, shortcuts, pages, hasActions} = useSourceActions(sourceId);
  const source = useSyncExternalStore(
    (listener) => {
      const stop = ctx.sources.subscribe(listener);
      return () => void stop();
    },
    () => ctx.sources.get(sourceId),
  );
  return (
    <SettingsPage title={source?.name ?? locales.SOURCES} goBack={navigation.goBack}>
      {source ? (
        <>
          {openAccount && (
            <Group>
              <Row
                title={locales.MANAGE_ACCOUNTS}
                avatar={profile?.avatarUrl}
                value={status}
                onPress={openAccount}
              />
            </Group>
          )}
          {hasActions && (
            <Group>
              {shortcuts.map((entry) => (
                <Row
                  key={entry.id}
                  title={entry.title}
                  onPress={
                    entry.requiresAccount && profile?.userId == null ? openAccount : entry.open
                  }
                />
              ))}
              {pages.map((page) => (
                <Row key={page.id} title={page.title} onPress={() => ctx.ui.navigate(page.id)} />
              ))}
            </Group>
          )}
        </>
      ) : (
        <Row
          title={locales.FAVORITE_SOURCE_DISABLED}
          value="插件管理"
          onPress={() => ctx.ui.navigate('plugins')}
        />
      )}
    </SettingsPage>
  );
}

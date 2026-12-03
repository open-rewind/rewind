// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useSyncExternalStore} from 'react';
import type {MusicAccount} from '@openrewind/music';
import {getContext} from '../../../shared/rewind-ui/runtime';
import type {Navigation} from '../../../shared/rewind-ui/navigation/types';
import locales from '../../../shared/rewind-ui/locales';
import {Group, Row, SettingsList} from '../features/settings/SettingsList';
import {isCatalogAccount} from '../../../shared/catalog-ui/accounts';

function AccountRow({account}: {account: MusicAccount}) {
  const ctx = getContext();
  const state = useSyncExternalStore(
    (listener) => account.subscribe(listener),
    () => account.snapshot(),
  );
  const title = useSyncExternalStore(
    (listener) => ctx.sources.subscribe(listener),
    () => ctx.sources.get(account.id)?.name ?? account.id,
  );
  return (
    <Row
      title={title}
      avatar={state.loginProfile?.avatarUrl}
      value={
        state.loginProfile
          ? state.loginProfile.nickname || locales.SIGNED_IN_ACCOUNT
          : locales.SIGNED_OUT
      }
      onPress={() =>
        ctx.ui.navigate(
          account.page,
          !state.loginProfile && isCatalogAccount(account) ? {login: true} : undefined,
        )
      }
    />
  );
}

export default function MusicAccounts({navigation}: {navigation: Pick<Navigation, 'goBack'>}) {
  const {catalogAccounts} = getContext();
  const accounts = useSyncExternalStore(
    (listener) => {
      const stop = catalogAccounts.subscribe(listener);
      return () => {
        void stop();
      };
    },
    () => catalogAccounts.list(),
  );
  return (
    <SettingsList title={locales.MANAGE_ACCOUNTS} goBack={navigation.goBack}>
      <Group>
        {accounts.map((account) => (
          <AccountRow key={account.id} account={account} />
        ))}
        {!accounts.length && <Row title={locales.NO_ACCOUNT_SOURCES} />}
      </Group>
    </SettingsList>
  );
}

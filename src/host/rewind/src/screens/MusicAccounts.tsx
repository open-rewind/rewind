// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useSyncExternalStore} from 'react';
import type {CatalogAccount} from '../../../shared/catalog-ui/accounts';
import {getContext} from '../../../shared/rewind-ui/runtime';
import type {Navigation} from '../../../shared/rewind-ui/navigation/types';
import locales from '../../../shared/rewind-ui/locales';
import {Group, Row, SettingsList} from '../features/settings/SettingsList';

function AccountRow({account}: {account: CatalogAccount}) {
  const state = useSyncExternalStore(account.subscribe, account.snapshot);
  const ctx = getContext();
  return (
    <Row
      title={ctx.sources.get(account.id)?.name ?? account.id}
      value={
        state.loginProfile
          ? state.loginProfile.nickname || locales.SIGNED_IN_ACCOUNT
          : locales.SIGNED_OUT
      }
      onPress={() => ctx.ui.navigate(account.page)}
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

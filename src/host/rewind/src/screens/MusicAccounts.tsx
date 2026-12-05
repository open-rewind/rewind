// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useSyncExternalStore} from 'react';
import {View} from 'react-native';
import type {MusicAccount} from '@openrewind/music';
import {getContext} from '../../../shared/rewind-ui/runtime';
import type {Navigation, ScreenProps} from '../../../shared/rewind-ui/navigation/types';
import {PageContainer} from '../../../shared/rewind-ui/components';
import locales from '../../../shared/rewind-ui/locales';
import {Group, Row, SettingsList} from '../features/settings/SettingsList';
import {isCatalogAccount} from '../../../shared/catalog-ui/accounts';
import DiscoveryFeed from './DiscoveryFeed';

function AccountRow({
  account,
  title,
  open,
}: {
  account: MusicAccount;
  title: string;
  open?: () => void;
}) {
  const ctx = getContext();
  const state = useSyncExternalStore(
    (listener) => account.subscribe(listener),
    () => account.snapshot(),
  );
  return (
    <Row
      title={title}
      avatar={state.loginProfile?.avatarUrl}
      value={
        state.loginProfile
          ? state.loginProfile.nickname?.trim() || locales.SIGNED_IN_ACCOUNT
          : locales.SIGNED_OUT
      }
      onPress={
        open ??
        (() =>
          ctx.ui.navigate(
            account.page,
            !state.loginProfile && isCatalogAccount(account) ? {login: true} : undefined,
          ))
      }
    />
  );
}

export default function MusicAccounts({navigation}: {navigation: Pick<Navigation, 'goBack'>}) {
  const ctx = getContext();
  const {catalogAccounts, sources} = ctx;
  const accounts = useSyncExternalStore(
    (listener) => {
      const stop = catalogAccounts.subscribe(listener);
      return () => {
        void stop();
      };
    },
    () => catalogAccounts.list(),
  );
  const enabled = useSyncExternalStore(
    (listener) => {
      const stop = sources.subscribe(listener);
      return () => void stop();
    },
    () => sources.list(),
  );
  return (
    <SettingsList title={locales.SOURCES} goBack={navigation.goBack}>
      <Group>
        {enabled.map(({id, name}) => {
          const account = accounts.find((entry) => entry.id === id);
          const open = () => ctx.rewindUi.navigate('MusicSource', {sourceId: id});
          return account ? (
            <AccountRow key={id} account={account} title={name} open={open} />
          ) : (
            <Row key={id} title={name} onPress={open} />
          );
        })}
        {!enabled.length && <Row title={locales.NO_SOURCES} />}
      </Group>
    </SettingsList>
  );
}

export function MusicSourceScreen({route, navigation}: ScreenProps<'MusicSource'>) {
  const ctx = getContext();
  const {sourceId} = route.params;
  const source = useSyncExternalStore(
    (listener) => {
      const stop = ctx.sources.subscribe(listener);
      return () => void stop();
    },
    () => ctx.sources.get(sourceId),
  );
  const account = useSyncExternalStore(
    (listener) => {
      const stop = ctx.catalogAccounts.subscribe(listener);
      return () => void stop();
    },
    () => ctx.catalogAccounts.get(sourceId),
  );
  return (
    <PageContainer largeTitle title={source?.name ?? locales.SOURCES} goBack={navigation.goBack}>
      {source ? (
        <DiscoveryFeed
          ctx={ctx}
          sourceId={sourceId}
          header={
            account && (
              <View style={{marginHorizontal: 20}}>
                <Group>
                  <AccountRow account={account} title={locales.MANAGE_ACCOUNTS} />
                </Group>
              </View>
            )
          }
        />
      ) : (
        <Row title={locales.FAVORITE_SOURCE_DISABLED} />
      )}
    </PageContainer>
  );
}

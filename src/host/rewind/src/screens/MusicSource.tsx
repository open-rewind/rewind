// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useSyncExternalStore} from 'react';
import {Text, View} from 'react-native';
import {useDisplayColors} from '../../../shared/rewind-ui/theme/useDisplayColors';
import type {MusicAccount} from '@openrewind/music';
import {getContext} from '../../../shared/rewind-ui/runtime';
import type {ScreenProps} from '../../../shared/rewind-ui/navigation/types';
import {PageContainer} from '../../../shared/rewind-ui/components';
import locales from '../../../shared/rewind-ui/locales';
import {Group, Row} from '../features/settings/SettingsList';
import {isCatalogAccount} from '../../../shared/catalog-ui/accounts';
import DiscoveryFeed from './DiscoveryFeed';

function AccountRow({account, title}: {account: MusicAccount; title: string}) {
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
      onPress={() =>
        ctx.ui.navigate(
          account.page,
          !state.loginProfile && isCatalogAccount(account) ? {login: true} : undefined,
        )
      }
    />
  );
}

export default function MusicSourceScreen({route, navigation}: ScreenProps<'MusicSource'>) {
  const ctx = getContext();
  const {sourceId} = route.params;
  const colors = useDisplayColors();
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
  const capabilities =
    source &&
    [
      source.playlists && '歌单',
      (source.lyrics || source.trackActions?.includes('lyric')) && '歌词',
      source.supportsQuality && '高音质',
      source.trackActions?.includes('download') && '下载',
      source.comments && (source.comments.post ? '互动评论' : '阅读评论'),
    ]
      .filter(Boolean)
      .join(' · ');
  return (
    <PageContainer largeTitle title={source?.name ?? locales.SOURCES} goBack={navigation.goBack}>
      {source ? (
        <DiscoveryFeed
          ctx={ctx}
          sourceId={sourceId}
          header={
            account || capabilities ? (
              <View style={{marginHorizontal: 20, gap: 12}}>
                {!!capabilities && (
                  <Text style={{color: colors.secondaryText, fontSize: 14}}>{capabilities}</Text>
                )}
                {account && (
                  <Group>
                    <AccountRow account={account} title={locales.MANAGE_ACCOUNTS} />
                  </Group>
                )}
              </View>
            ) : null
          }
        />
      ) : (
        <Row
          title={locales.FAVORITE_SOURCE_DISABLED}
          value="插件管理"
          onPress={() => ctx.ui.navigate('plugins')}
        />
      )}
    </PageContainer>
  );
}

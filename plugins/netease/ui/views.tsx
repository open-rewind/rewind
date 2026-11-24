// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import {ScrollView} from 'react-native';
import {
  registerRewindScreen,
  registerRewindViews,
} from '../../../src/host/shared/rewind-ui/navigation/contributions';
import locales from '../../../src/host/shared/rewind-ui/locales';
import {registerCatalogViews} from '../../../src/host/shared/catalog-ui/views';
import {openCatalogAccount, readLegacy} from '../../../src/host/shared/catalog-ui/accounts';
import {neteaseHome} from './home';
import {SettingItem} from '../../../src/host/shared/rewind-ui/components';
import {registerRadio} from './registerRadio';
import keys from '../../../src/host/shared/rewind-ui/storage/keys';
import type {
  NeteaseAccount,
  Playlist,
  PlaylistCache,
} from '../../../src/host/shared/rewind-ui/storage/models';
import image from './netease.png';
import Charts from './Charts';
import Cloud from './Cloud';
import FollowPage from './FollowPage';
import HappyBirthday from './HappyBirthday';
import HotPlaylist from './HotPlaylist';
import ListenRecord from './ListenRecord';
import Msg from './Msg';
import MsgHistory from './MsgHistory';
import MusicRecommend from './MusicRecommend';
import NeteaseLogin from './NeteaseLogin';
import PlaylistIntersection from './PlaylistIntersection';
import Radio from './Radio';
import RadioDetail from './RadioDetail';
import SubNewSongs from './SubNewSongs';
import UserInfo from './UserInfo';

export async function registerNeteaseViews(ctx: Context) {
  const account = await openCatalogAccount(ctx, {
    key: 'netEase',
    page: 'NeteaseLogin',
    home: neteaseHome(ctx),
    async migrateDetails(legacy) {
      const [playlistCache, charts, otherUsers] = await Promise.all([
        readLegacy<PlaylistCache[]>(legacy, keys.netEasePlaylistCache),
        readLegacy<Playlist[]>(legacy, keys.charts),
        readLegacy<NeteaseAccount[]>(legacy, keys.restUsers),
      ]);
      return {playlistCache, charts, otherUsers};
    },
  });
  ctx.catalogAccounts.register(account);
  registerRewindViews(ctx, () => [
    ctx.inject(['playback', 'queue'], (scope) => {
      registerRadio(scope);
    }).dispose,
    ctx.ui.registerPage({
      id: ctx.pluginId + '/source',
      title: locales.NETEASE_MUSIC,
      location: 'source',
      order: 10,
      image,
      component: () => (
        <ScrollView contentContainerStyle={{paddingHorizontal: 20, paddingBottom: 20}}>
          <SettingItem
            title={locales.MANAGE_ACCOUNTS}
            showChevron
            onPress={() => ctx.ui.navigate('NeteaseLogin')}
          />
          <SettingItem
            title={locales.RECOMMEND}
            showChevron
            onPress={() => ctx.ui.navigate('MusicRecommend')}
          />
          <SettingItem
            title={locales.PRIVATE_FM}
            onPress={() => ctx.get('personalRadio')?.toggle()}
          />
          <SettingItem
            title={locales.CLOUD_DRIVE}
            showChevron
            onPress={() => ctx.ui.navigate('Cloud')}
          />
          <SettingItem
            title={locales.HOT_PLAYLISTS}
            showChevron
            onPress={() => ctx.ui.navigate('HotPlaylist')}
          />
          <SettingItem
            title={locales.CHARTS}
            showChevron
            onPress={() => ctx.ui.navigate('Charts')}
          />
          <SettingItem
            title={locales.RADIOS}
            showChevron
            onPress={() => ctx.ui.navigate('Radio')}
          />
          <SettingItem
            title={locales.SUB_NEW_SONGS}
            showChevron
            onPress={() => ctx.ui.navigate('SubNewSongs')}
          />
          <SettingItem title={locales.INBOX} showChevron onPress={() => ctx.ui.navigate('Msg')} />
        </ScrollView>
      ),
    }),
    ...registerCatalogViews(ctx, 'netEase', {
      details: true,
      async load(query, signal) {
        const catalog = ctx.sources.get(ctx.pluginId)?.catalog;
        if (catalog?.kind !== 'netease') throw new Error('网易云音源未启用');
        const response = await catalog.api.withSignal(signal).search_suggest(query);
        if (response.code !== 200) throw new Error('搜索建议失败（' + response.code + '）');
        const data = response.result;
        if (!data) throw new Error('搜索建议响应缺少结果');
        return {songs: data.songs ?? [], albums: data.albums ?? [], artists: data.artists ?? []};
      },
    }),
    registerRewindScreen(
      ctx,
      'NeteaseLogin',
      {title: locales.NETEASE_MUSIC, location: 'account', order: 10, image},
      ({navigation}) => <NeteaseLogin navigation={navigation} />,
    ),
    registerRewindScreen(ctx, 'Charts', {title: locales.CHARTS}, Charts),
    registerRewindScreen(ctx, 'Cloud', {title: locales.CLOUD_DRIVE}, Cloud),
    registerRewindScreen(ctx, 'FollowPage', {title: '关注'}, FollowPage),
    registerRewindScreen(ctx, 'HappyBirthday', {title: '生日快乐'}, HappyBirthday),
    registerRewindScreen(ctx, 'HotPlaylist', {title: locales.HOT_PLAYLISTS}, HotPlaylist),
    registerRewindScreen(ctx, 'ListenRecord', {title: '听歌排行'}, ListenRecord),
    registerRewindScreen(ctx, 'Msg', {title: locales.INBOX}, Msg),
    registerRewindScreen(ctx, 'MsgHistory', {title: locales.INBOX}, MsgHistory),
    registerRewindScreen(ctx, 'MusicRecommend', {title: locales.RECOMMEND}, MusicRecommend),
    registerRewindScreen(ctx, 'PlaylistIntersection', {title: '歌单交集'}, PlaylistIntersection),
    registerRewindScreen(ctx, 'Radio', {title: locales.RADIOS}, ({navigation}) => (
      <Radio navigation={navigation} />
    )),
    registerRewindScreen(ctx, 'RadioDetail', {title: locales.RADIOS}, (props) => (
      <RadioDetail {...props} />
    )),
    registerRewindScreen(ctx, 'SubNewSongs', {title: locales.SUB_NEW_SONGS}, SubNewSongs),
    registerRewindScreen(ctx, 'UserInfo', {title: '用户资料'}, UserInfo),
    registerRewindScreen(ctx, 'UserManager', {title: locales.MANAGE_ACCOUNTS}, ({navigation}) => (
      <NeteaseLogin navigation={navigation} />
    )),
  ]);
}

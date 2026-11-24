// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import {
  registerRewindScreen,
  registerRewindViews,
} from '../../../src/host/shared/rewind-ui/navigation/contributions';
import locales from '../../../src/host/shared/rewind-ui/locales';
import {registerCatalogViews} from '../../../src/host/shared/catalog-ui/views';
import {openCatalogAccount, readLegacy} from '../../../src/host/shared/catalog-ui/accounts';
import {neteaseHome} from './home';
import {registerShortcut} from '../../../src/host/shared/catalog-ui/shortcuts';
import tabIcons from '../../../src/host/shared/rewind-ui/theme/tabIcons';
import DrawerLinks from './DrawerLinks';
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
    ctx.ui.registerSlot('rewind.drawer', {id: 'netease.links', component: DrawerLinks}),
    registerShortcut(
      ctx,
      {id: 'recommend', title: locales.RECOMMEND, icon: tabIcons.DATE, order: 2},
      () => ctx.ui.navigate('MusicRecommend'),
    ),
    registerShortcut(
      ctx,
      {id: 'radio', title: locales.RADIOS, icon: tabIcons.RADIO, order: 4},
      () => ctx.ui.navigate('Radio'),
    ),
    ctx.inject(['playback', 'queue'], (scope) => {
      const radio = registerRadio(scope);
      registerShortcut(
        scope,
        {id: 'privateFM', title: locales.PRIVATE_FM, icon: tabIcons.FM, order: 5},
        radio.toggle,
      );
    }).dispose,
    registerShortcut(
      ctx,
      {id: 'hotPlaylist', title: locales.HOT_PLAYLISTS, icon: tabIcons.PLAY_LIST, order: 6},
      () => ctx.ui.navigate('HotPlaylist'),
    ),
    registerShortcut(
      ctx,
      {id: 'charts', title: locales.CHARTS, icon: tabIcons.CHARTS, order: 7},
      () => ctx.ui.navigate('Charts'),
    ),
    registerShortcut(
      ctx,
      {id: 'subNewSongs', title: locales.SUB_NEW_SONGS, icon: tabIcons.SUB_NEW_SONGS, order: 8},
      () => ctx.ui.navigate('SubNewSongs'),
    ),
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

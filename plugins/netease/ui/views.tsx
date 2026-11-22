// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import {registerRewindScreen, registerRewindViews} from '../../rewind/src/navigation/contributions';
import locales from '../../rewind/src/locales';
import {registerCatalogViews} from '../../shared/catalog-ui/views';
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
import UserManager from './UserManager';

export function registerNeteaseViews(ctx: Context) {
  registerRewindViews(ctx, () => [
    ...registerCatalogViews(ctx, 'netEase'),
    registerRewindScreen(
      ctx,
      'NeteaseLogin',
      {title: locales.NETEASE_MUSIC, location: 'account', order: 10, image},
      NeteaseLogin,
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
    registerRewindScreen(ctx, 'UserManager', {title: '账号管理'}, UserManager),
  ]);
}

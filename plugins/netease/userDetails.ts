// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {NeteaseCatalog, SourceUserDetails} from '@openrewind/music';
import {neteaseArtwork} from '../../src/host/shared/catalog-ui/services/netease/artwork';
import {playlistRoute} from '../../src/host/shared/catalog-ui/services/entityRoutes';

export function neteaseUserDetails(catalog: NeteaseCatalog): SourceUserDetails {
  return {
    async read(id, signal) {
      const response = await catalog.withSignal(signal).user_detail(id);
      if (!response?.profile)
        throw new Error(
          response?.code === 301 ? '请登录网易云音乐' : response?.message || '用户资料读取失败',
        );
      const {profile: user, listenSongs, peopleCanSeeMyPlayRecord} = response;
      const profile = {...user, userId: user.userId ?? id};
      return {
        title: user.nickname,
        artwork: neteaseArtwork(user.avatarUrl, 300),
        subtitle: user.signature,
        actions: [
          {title: '关注与粉丝', page: {id: 'FollowPage', params: {profile}}},
          ...(peopleCanSeeMyPlayRecord && listenSongs != null
            ? [
                {
                  title: '听歌排行',
                  subtitle: `${listenSongs} 首`,
                  page: {id: 'ListenRecord', params: {profile}},
                },
              ]
            : []),
        ],
      };
    },
    async playlists(id, signal) {
      const response = await catalog.withSignal(signal).user_playlist(id);
      if (!response?.playlist) throw new Error(response?.message || '用户歌单读取失败');
      return response.playlist.flatMap((item) =>
        item.id == null || !item.name
          ? []
          : [
              {
                id: String(item.id),
                title: item.name,
                artwork: neteaseArtwork(item.coverImgUrl, 200),
                subtitle: item.trackCount == null ? undefined : `${item.trackCount} 首`,
                page: {id: 'PlaylistPage', params: playlistRoute({api: 'netEase', playlist: item})},
                action: {title: '歌单交集', page: {id: 'PlaylistIntersection', params: {item}}},
              },
            ],
      );
    },
  };
}

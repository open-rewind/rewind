// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {NeteaseCatalog, SourceUserDetails} from '@openrewind/music';
import {neteaseArtwork} from '../../src/host/shared/catalog-ui/services/netease/artwork';
import locales from '../../src/host/shared/rewind-ui/locales';

export function neteaseUserDetails(sourceId: string, catalog: NeteaseCatalog): SourceUserDetails {
  return {
    async read(id, signal) {
      const response = await catalog.withSignal(signal).user_detail(id);
      if (!response?.profile)
        throw new Error(
          response?.code === 301 ? locales.NETEASE_NOT_LOGIN : response?.message || locales.ERROR,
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
                  title: locales.LISTEN_RECORD,
                  subtitle: `${listenSongs} ${locales.SONG_COUNT}`,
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
                subtitle:
                  item.trackCount == null ? undefined : `${item.trackCount} ${locales.SONG_COUNT}`,
                page: {id: sourceId + '.Playlist', params: {api: 'netEase', playlist: item}},
                action: {title: '歌单交集', page: {id: 'PlaylistIntersection', params: {item}}},
              },
            ],
      );
    },
  };
}

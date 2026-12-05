// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {MediaResult} from '../rewind-ui/components/PagedMediaList';
import type {Navigation} from '../rewind-ui/navigation/types';
import type {OnlineProvider} from './services/providers';
import type {SearchEntity} from './services/searchEntities';
import {sourceIds} from './services/sourceIds';

export function collectionResult(
  kind: 'playlists' | 'users',
  api: OnlineProvider,
  item: SearchEntity,
  navigation: Pick<Navigation, 'navigate'>,
): MediaResult {
  if (kind === 'playlists') {
    const id = item.id ?? item.dissid;
    const title = item.name || item.dissname;
    if (id == null || !title) throw new Error('搜索歌单缺少标识或名称');
    const count = item.trackCount ?? item.song_count;
    return {
      id: String(id),
      title,
      artwork: item.coverImgUrl || item.imgurl?.replace(/^http:/, 'https:'),
      subtitle: [
        item.creator?.nickname || item.creator?.name,
        count == null ? undefined : count + ' 首',
      ]
        .filter(Boolean)
        .join(' · '),
      onPress: () => navigation.navigate('Playlist', {api, playlist: item}),
    };
  }
  if (api === 'netEase') {
    const {userId, nickname} = item;
    if (userId == null || !nickname) throw new Error('网易云音乐用户缺少标识或昵称');
    return {
      id: String(userId),
      title: nickname,
      subtitle: item.signature,
      artwork: item.avatarUrl,
      round: true,
      onPress: () =>
        navigation.navigate('UserPage', {
          sourceId: sourceIds.netEase,
          id: String(userId),
          title: nickname,
          artwork: item.avatarUrl,
          subtitle: item.signature,
        }),
    };
  }
  const {encrypt_uin: id, title} = item;
  if (!id || !title) throw new Error('QQ 音乐用户缺少标识或昵称');
  return {
    id,
    title,
    subtitle: item.fans_title,
    artwork: item.pic?.replace(/^http:/, 'https:'),
    round: true,
    onPress: () =>
      navigation.navigate('UserPage', {
        sourceId: sourceIds.qqMusic,
        id,
        title,
        artwork: item.pic?.replace(/^http:/, 'https:'),
        subtitle: item.fans_title,
      }),
  };
}

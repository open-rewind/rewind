// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {SourceArtistDetails, QQMusicCatalog} from '@openrewind/music';
import {qqTrack} from './sourcePlaylists';

export function qqArtistDetails(
  sourceId: string,
  catalog: QQMusicCatalog,
  sessionCatalog: (signal: AbortSignal) => QQMusicCatalog,
): SourceArtistDetails {
  return {
    async read(id, signal) {
      const songs = await catalog.withSignal(signal).artist_song(id);
      if (!songs) throw new Error('QQ 音乐响应缺少艺人曲目');
      return {
        tracks: songs.map(({songInfo}) => qqTrack(sourceId, songInfo)),
        artwork:
          'https://y.gtimg.cn/music/photo_new/T001R500x500M000' + encodeURIComponent(id) + '.jpg',
        webUrl: 'https://y.qq.com/n/yqq/singer/' + encodeURIComponent(id),
      };
    },
    async albums(id, signal) {
      const albums = await catalog.withSignal(signal).album(id);
      if (!albums) throw new Error('QQ 音乐响应缺少艺人作品');
      return albums.flatMap((item) => {
        const mid = typeof item.albumMID === 'string' ? item.albumMID : item.mid || item.albummid;
        const title = item.albumName || item.albumname || item.name;
        if (!mid || !title) return [];
        return [
          {
            id: mid,
            title,
            artwork:
              'https://y.gtimg.cn/music/photo_new/T002R240x240M000' +
              encodeURIComponent(mid) +
              '.jpg',
            subtitle: typeof item.pubTime === 'string' ? item.pubTime : item.publicTime,
            kind:
              typeof item.albumtype !== 'string'
                ? undefined
                : item.albumtype.includes('专辑')
                  ? 'album'
                  : 'single',
          },
        ];
      });
    },
    async videos(id, signal) {
      const videos = await catalog.withSignal(signal).artist_mv(id);
      if (!videos) throw new Error('QQ 音乐响应缺少艺人音画');
      return videos.flatMap((item) => {
        const vid = typeof item.vid === 'string' ? item.vid : item.v_id;
        const title = typeof item.title === 'string' ? item.title : item.mv_name || item.name;
        return vid && title
          ? [
              {
                id: vid,
                title,
                artwork: (item.pic || item.mv_pic_url)?.replace(/^http:/, 'https:'),
                subtitle: typeof item.date === 'string' ? item.date : undefined,
                page: {id: sourceId + '.Video', params: {api: 'qqMusic', mvid: vid}},
              },
            ]
          : [];
      });
    },
    favorite: {
      has: (id, signal) => sessionCatalog(signal).artistFollowed(id),
      async set(id, liked, signal) {
        const response = await sessionCatalog(signal).like_artist({mid: id, isLike: liked});
        if (response.code !== 0)
          throw new Error(
            response.message || response.msg || 'QQ 音乐收藏失败（' + response.code + '）',
          );
      },
    },
  };
}

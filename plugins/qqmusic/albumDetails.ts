// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {QQMusicCatalog} from '@openrewind/music';
import type {OfficialAlbumDetails} from '../../src/host/shared/catalog-ui/services/officialCatalog';
import {qqTrack} from './sourcePlaylists';

export function qqAlbumDetails(sourceId: string, catalog: QQMusicCatalog): OfficialAlbumDetails {
  return {
    async read(id, signal) {
      const response = await catalog.withSignal(signal).album_song(id);
      if (!response?.list) throw new Error('QQ 音乐响应缺少专辑或曲目列表');
      return {
        tracks: response.list.map((item) => qqTrack(sourceId, item)),
        title: response.name,
        artist: response.singername,
        published: response.aDate,
        company: response.company,
        description: response.desc,
      };
    },
  };
}

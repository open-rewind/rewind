// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {AlbumRoute} from '@openrewind/music';
import {isOnlineProvider, type Provider} from './providers';
import type {SearchEntity} from './searchEntities';
import {sourceIds} from './sourceIds';
import {neteaseArtwork} from './netease/artwork';

export function albumRoute(api: Provider, item: SearchEntity): AlbumRoute | undefined {
  if (!isOnlineProvider(api)) return;
  const id = api === 'netEase' ? item.id : item.albumMID || item.mid || item.albummid;
  if (id == null || id === '') return;
  return {
    sourceId: sourceIds[api],
    id: String(id),
    title: item.albumName || item.name || item.albumname,
    artwork: api === 'netEase' ? neteaseArtwork(item.picUrl, 500) : item.albumPic,
  };
}

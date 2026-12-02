// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {getContext} from '../../shared/rewind-ui/runtime';
import {getApi} from '../../shared/catalog-ui/services/trackFields';
import type {OnlineProvider, Provider} from '../../shared/catalog-ui/services/providers';
import type {TrackFields} from '../../shared/catalog-ui/services/track';
import type {SourceTrackAction} from '@openrewind/music';
import type {Context} from '@openrewind/core';
import {sourceIds} from '../../shared/catalog-ui/services/sourceIds';
import {officialCatalog} from '../../shared/catalog-ui/services/officialCatalog';
import {playlistDestination} from '../../playlists/destinations';

export function onlineProvider(
  track: TrackFields,
  fallback?: Provider,
): OnlineProvider | undefined {
  if (track.sourceRef) {
    if (track.sourceRef.sourceId === 'org.openrewind.netease') return 'netEase';
    if (track.sourceRef.sourceId === 'org.openrewind.qqmusic') return 'qqMusic';
    return undefined;
  }
  const api = getApi(track, fallback);
  if (api === 'netEase') return 'netEase';
  if (api === 'qqMusic') return 'qqMusic';
  return undefined;
}
export function platformCatalog(api: OnlineProvider) {
  const sourceId = api === 'netEase' ? 'org.openrewind.netease' : 'org.openrewind.qqmusic';
  const catalog = officialCatalog(getContext().sources.get(sourceId));
  const kind = api === 'netEase' ? 'netease' : 'qqmusic';
  if (catalog?.kind !== kind)
    throw new Error(api === 'netEase' ? '网易云音源未启用' : 'QQ 音乐音源未启用');
  return catalog;
}
export function requireOnlineTrack(track: TrackFields, fallback?: Provider): OnlineProvider {
  const api = onlineProvider(track, fallback);
  if (!api) throw new Error('该音源未提供此平台操作');
  platformCatalog(api);
  return api;
}

export type TrackAction = 'queue' | 'collect' | SourceTrackAction;
export function trackSourceId(track: TrackFields, fallback?: Provider) {
  const api = getApi(track, fallback);
  return track.sourceRef?.sourceId ?? sourceIds[api as keyof typeof sourceIds] ?? api;
}
export function trackActions(
  track: TrackFields,
  fallback?: Provider,
  ctx?: Context,
): readonly TrackAction[] {
  const source = ctx?.sources.get(trackSourceId(track, fallback));
  const supportsExport = onlineProvider(track, fallback) !== undefined && !!officialCatalog(source);
  return [
    'queue',
    ...(ctx && source && playlistDestination(ctx, source)?.add ? (['collect'] as const) : []),
    ...(source?.comments ? (['comment'] as const) : []),
    ...(source?.trackActions?.filter((action) => action !== 'comment' && (action !== 'download' || supportsExport)) ?? []),
  ];
}

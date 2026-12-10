// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {getContext} from '../../shared/rewind-ui/runtime';
import {getApi} from '../../shared/catalog-ui/services/trackFields';
import type {OnlineProvider, Provider} from '../../shared/catalog-ui/services/providers';
import type {Artist, TrackFields} from '../../shared/catalog-ui/services/track';
import {extractSingerItem} from '../../shared/catalog-ui/services/trackInfo';
import type {SourceTrackAction} from '@openrewind/music';
import type {Context} from '@openrewind/core';
import {sourceIds} from '../../shared/catalog-ui/services/sourceIds';
import {officialCatalog} from '../../shared/catalog-ui/services/officialCatalog';
import {collectDestinations} from '../../playlists/destinations';
import {artistRoute} from '../../shared/catalog-ui/services/entityRoutes';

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

export type TrackAction = 'queue' | 'collect' | Exclude<SourceTrackAction, 'download'>;
export function trackSourceId(track: TrackFields, fallback?: Provider) {
  const api = getApi(track, fallback);
  return track.sourceRef?.sourceId ?? sourceIds[api as keyof typeof sourceIds] ?? api;
}

export function trackArtistSource(ctx: Context, track: TrackFields, api: Provider) {
  const source = ctx.sources.get(trackSourceId(track, api));
  if (
    source &&
    (source.entityTracks || (!onlineProvider(track, api) && source.artistDetails)) &&
    ctx.ui.pages().some(({id}) => id === 'source-entity' || id === 'ArtistPage')
  )
    return source.id;
}

export function trackArtists(track: TrackFields, api: Provider, entitySourceId?: string) {
  const online = onlineProvider(track, api);
  const artists = entitySourceId ? track.artists : online && extractSingerItem(track, online);
  return (artists || []).filter(
    (artist): artist is Artist & {name: string} =>
      !!artist.name &&
      artist.name !== '<unknown>' &&
      (online === 'qqMusic' && !entitySourceId
        ? !!artist.mid
        : artist.id != null && artist.id !== ''),
  );
}

export function openTrackArtist(
  ctx: Context,
  artist: Artist & {name: string},
  track: TrackFields,
  api: Provider,
  entitySourceId?: string,
) {
  if (entitySourceId && artist.id != null) {
    const source = ctx.sources.get(entitySourceId);
    if (source?.artistDetails && ctx.ui.pages().some(({id}) => id === 'ArtistPage')) {
      ctx.rewindUi.navigate('ArtistPage', {
        sourceId: entitySourceId,
        id: String(artist.id),
        title: artist.name,
      });
      return true;
    }
    if (!source?.entityTracks) return false;
    ctx.ui.navigate('source-entity', {
      sourceId: entitySourceId,
      kind: 'artist',
      id: String(artist.id),
      title: artist.name,
    });
    return true;
  }
  const online = onlineProvider(track, api);
  if (!online || !ctx.sources.get(trackSourceId(track, online))) return false;
  const route = artistRoute(online, artist);
  if (!route) return false;
  ctx.rewindUi.navigate('ArtistPage', route);
  return true;
}
export function trackActions(
  track: TrackFields,
  fallback?: Provider,
  ctx?: Context,
): readonly TrackAction[] {
  const id = trackSourceId(track, fallback);
  const source = ctx?.sources.get(id);
  return [
    'queue',
    ...(ctx && collectDestinations(ctx, id).length ? (['collect'] as const) : []),
    ...(source?.comments ? (['comment'] as const) : []),
    ...(source?.trackActions?.filter(
      (action) => action !== 'comment' && action !== 'download' && action !== 'lyric',
    ) ?? []),
  ];
}

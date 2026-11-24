import type {Context} from '@openrewind/core';
import type {Track, TrackRef, QueueSnapshot as ServiceQueueSnapshot} from '@openrewind/music';
import type {QueueSnapshot} from '../../rewind-ui/player/types';
import type {Provider} from './providers';
import type {TrackFields} from './track';
import {getApi, getUid} from './trackFields';
import {extractFullInfo, normalizeTrack} from './trackInfo';

export const sourceIds = {
  netEase: 'org.openrewind.netease',
  qqMusic: 'org.openrewind.qqmusic',
  local: 'org.openrewind.local',
} as const;
export type RewindTrack = TrackFields & {sourceRef?: TrackRef; queueEntryId?: string};

export function toTrack(song: RewindTrack, api: Provider = getApi(song)): Track {
  const provider = getApi(song, api);
  const normalized = normalizeTrack(song, provider);
  const id =
    provider === 'netEase' && song.mainTrackId
      ? song.mainTrackId
      : provider === 'local'
        ? song.id
        : getUid(song);
  if (!song.sourceRef && (id === undefined || id === null || id === ''))
    throw new Error('歌曲缺少音源标识');
  const {queueEntryId: _entry, sourceRef: _ref, ...catalogTrack} = song;
  return {
    ref: song.sourceRef ?? {
      sourceId: sourceIds[provider as keyof typeof sourceIds] ?? provider,
      trackId: String(id),
    },
    title: normalized.title ?? '',
    artists: normalized.artists,
    album: normalized.album || undefined,
    artwork:
      provider === 'local' && song.albumId != null
        ? 'content://media/external/audio/albumart/' + song.albumId
        : normalized.artwork || undefined,
    durationMs: normalized.duration ?? undefined,
    catalogTrack: {...catalogTrack, api: provider},
  };
}

export function fromTrack(track: Track): RewindTrack {
  const api =
    (Object.keys(sourceIds) as (keyof typeof sourceIds)[]).find(
      (provider) => sourceIds[provider] === track.ref.sourceId,
    ) ?? track.ref.sourceId;
  return {
    ...(track.catalogTrack ?? {}),
    api,
    sourceRef: track.ref,
    id: track.catalogTrack?.id ?? track.ref.trackId,
    ...(api === 'qqMusic' ? {songmid: track.catalogTrack?.songmid ?? track.ref.trackId} : {}),
    name: track.title,
    title: track.title,
    singer:
      track.catalogTrack?.singer ??
      (api === 'local' ? track.artists.join(' / ') : track.artists.map((name) => ({name}))),
    album: track.catalogTrack?.album ?? track.album,
    img: track.artwork,
    coverUrl: track.artwork,
    dt: track.durationMs,
    ...(api === 'local'
      ? {
          path:
            track.catalogTrack?.path ?? 'content://media/external/audio/media/' + track.ref.trackId,
        }
      : {}),
  };
}

const projections = new WeakMap<ServiceQueueSnapshot, QueueSnapshot>();

export function getPlayerQueue(ctx: Context): QueueSnapshot {
  const queue = ctx.queue.snapshot();
  const cached = projections.get(queue);
  if (cached) return cached;
  const tracks = queue.entries.map(({track, entryId}) => ({
    ...fromTrack(track),
    queueEntryId: entryId,
  }));
  const index = queue.entries.findIndex(({entryId}) => entryId === queue.currentId);
  const songItem = tracks[index] ?? null;
  const info = songItem ? extractFullInfo(songItem) : null;
  const result = {
    tracks,
    songItem,
    playingIndex: index < 0 ? null : index,
    api: songItem?.api ?? null,
    songItemInfo: {song: info?.song ?? null, singer: info?.singer ?? null, uid: info?.uid},
  };
  projections.set(queue, result);
  return result;
}

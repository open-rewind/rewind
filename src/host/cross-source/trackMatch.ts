import {getSinger, getSong} from '../shared/catalog-ui/services/trackFields';
import type {TrackFields} from '../shared/catalog-ui/services/track';
import type {Track} from '@openrewind/music';

const normalize = (value: string) => value.normalize('NFKC').toLowerCase().replace(/\s+/g, '');
const artists = (song: TrackFields) => {
  const value = getSinger(song);
  return typeof value === 'string'
    ? [normalize(value)]
    : (value?.flatMap((artist) =>
        typeof artist.name === 'string' ? [normalize(artist.name)] : [],
      ) ?? []);
};
const duration = (song: TrackFields) =>
  song.dt ?? song.duration ?? (song.interval == null ? undefined : song.interval * 1000);

export function matchingRecordings(track: Track, candidates: readonly Track[]) {
  const title = normalize(track.title);
  const artists = track.artists.map(normalize).filter(Boolean).sort().join('/');
  if (!title || !artists) return [];
  const album = normalize(track.album ?? '');
  const matches = candidates.flatMap((candidate) => {
    if (
      track.ref.sourceId === candidate.ref.sourceId ||
      normalize(candidate.title) !== title ||
      candidate.artists.map(normalize).filter(Boolean).sort().join('/') !== artists
    )
      return [];
    const sameAlbum = !!album && normalize(candidate.album ?? '') === album;
    const difference =
      track.durationMs && candidate.durationMs
        ? Math.abs(track.durationMs - candidate.durationMs)
        : Infinity;
    if (difference > 2000 && (!sameAlbum || Number.isFinite(difference))) return [];
    return [{candidate, sameAlbum, difference}];
  });
  matches.sort((a, b) => Number(b.sameAlbum) - Number(a.sameAlbum) || a.difference - b.difference);
  const seen = new Set<string>();
  return matches.flatMap(({candidate}) => {
    const key = JSON.stringify([
      candidate.ref.sourceId,
      normalize(candidate.album ?? ''),
      candidate.durationMs == null ? null : Math.round(candidate.durationMs / 1000),
    ]);
    if (seen.has(key)) return [];
    seen.add(key);
    return [candidate];
  });
}

export function findMatchingTrack<T extends TrackFields>(source: TrackFields, candidates: T[]) {
  const name = getSong(source);
  const singers = artists(source);
  if (!name || !singers.length) return undefined;
  const milliseconds = duration(source);
  return candidates.find((song) => {
    if (normalize(getSong(song) ?? '') !== normalize(name)) return false;
    const names = artists(song);
    if (!singers.every((singer) => names.includes(singer))) return false;
    const other = duration(song);
    return milliseconds == null || other == null || Math.abs(milliseconds - other) <= 2000;
  });
}

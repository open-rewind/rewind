// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {parseTimedLyrics, type CatalogTrackFields, type TrackLyrics} from '@openrewind/music';
import * as z from 'zod/mini';
import {emptyLyrics} from '../shared/catalog-ui/lyricData';
import {normalizeTrack} from '../shared/catalog-ui/services/trackInfo';
import {findMatchingTrack} from './trackMatch';

const records = z.array(
  z.object({
    trackName: z.string(),
    artistName: z.string(),
    duration: z.number(),
    syncedLyrics: z.nullable(z.string()),
    instrumental: z.boolean(),
  }),
);

export async function searchLrcLib(
  track: CatalogTrackFields,
  signal: AbortSignal,
): Promise<TrackLyrics> {
  const {title, artists, duration} = normalizeTrack(track);
  const artist = artists[0];
  if (!title || !artist) return emptyLyrics();
  const {versionName} = await import('../shared/rewind-ui/native/info');
  signal.throwIfAborted();
  const response = await fetch(
    'https://lrclib.net/api/search?track_name=' +
      encodeURIComponent(title) +
      '&artist_name=' +
      encodeURIComponent(artist),
    {
      signal: signal as RequestInit['signal'],
      credentials: 'omit',
      headers: {'User-Agent': 'OpenRewind v' + versionName + ' (https://open-rewind.github.io/)'},
    },
  );
  if (!response.ok) throw new Error('LRCLIB HTTP ' + response.status);
  const results = records.parse(await response.json());
  signal.throwIfAborted();
  const candidates = results.flatMap((record) => {
    if (!record.syncedLyrics || record.instrumental) return [];
    const dt = Math.round(record.duration * 1000);
    const singer = [record.artistName, ...record.artistName.split(/,\s+/)].map((name) => ({name}));
    const match = findMatchingTrack(track, [{name: record.trackName, singer, dt}]);
    return match
      ? [{text: record.syncedLyrics, difference: duration == null ? 0 : Math.abs(duration - dt)}]
      : [];
  });
  for (const candidate of candidates.sort((a, b) => a.difference - b.difference)) {
    const lyric = parseTimedLyrics(candidate.text);
    if (lyric.length)
      return {lyric, hasTrans: lyric.some((row) => !!row.trans), sourceId: 'lrclib'};
  }
  return emptyLyrics();
}

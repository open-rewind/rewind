// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Track} from '@openrewind/music';

const durationToleranceMs = 2000;
const normalize = (value: string) => value.normalize('NFKC').trim().toLowerCase();

export function preferredRecording(
  options: readonly Track[],
  choice: Track | undefined,
  downloaded: (track: Track) => boolean,
  online: boolean,
) {
  const local = (t: Track) => t.ref.sourceId === 'org.openrewind.local';
  if (choice && options.includes(choice) && (online || local(choice) || downloaded(choice)))
    return choice;
  return options.find(local) ?? options.find(downloaded) ?? options[0];
}

export function groupRecordings(tracks: readonly Track[]) {
  const buckets = new Map<string, {track: Track; duration: number}[]>();
  for (const track of tracks) {
    const {durationMs} = track;
    const title = normalize(track.title);
    const album = normalize(track.album ?? '');
    const artists = track.artists.map(normalize).filter(Boolean).sort();
    if (
      !title ||
      !album ||
      !artists.length ||
      !durationMs ||
      durationMs < 0 ||
      !Number.isFinite(durationMs)
    )
      continue;
    const key = JSON.stringify([title, artists, album]);
    const candidate = {track, duration: durationMs};
    const bucket = buckets.get(key);
    if (bucket) bucket.push(candidate);
    else buckets.set(key, [candidate]);
  }
  const matches = new Map<Track, readonly Track[]>();
  for (const bucket of buckets.values()) {
    if (bucket.length < 2) continue;
    const durations = bucket.map(({duration}) => duration);
    if (Math.max(...durations) - Math.min(...durations) > durationToleranceMs) continue;
    const options = bucket.map(({track}) => track);
    if (new Set(options.map(({ref}) => ref.sourceId)).size !== options.length) continue;
    for (const option of options) matches.set(option, options);
  }
  return matches;
}

// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {getApi} from '../services/trackFields';
import type {TrackFields} from '../services/track';
import type {SavedQueue} from '../storage/models';
import type {Provider} from '../services/providers';

export function sourceFilter(ids: readonly string[]) {
  const removed = new Set(ids.map((id) => 'plugin:' + id));
  const keep = (track: TrackFields) => !removed.has(getApi(track));
  return {
    keep,
    keepProvider: (provider: Provider) => !removed.has(provider),
    queue(queue: SavedQueue) {
      const tracks = queue.tracks.filter(keep);
      if (tracks.length === queue.tracks.length) return {queue, resetTime: false};
      const selected = queue.tracks[queue.index];
      const index = Math.min(
        queue.tracks.slice(0, queue.index).filter(keep).length,
        tracks.length - 1,
      );
      return {
        queue: tracks.length ? {...queue, tracks, index, api: getApi(tracks[index])} : null,
        resetTime: !selected || !keep(selected),
      };
    },
  };
}

// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {MusicSource} from '@openrewind/music';

export function scopeSource(source: MusicSource) {
  const requests = new Set<AbortController>();
  let active = true;
  const stop = () => {
    active = false;
    for (const controller of requests) controller.abort();
    requests.clear();
  };

  async function run<T>(signal: AbortSignal, task: (signal: AbortSignal) => Promise<T>) {
    if (!active) throw new Error('音源已停用');
    signal.throwIfAborted();
    const controller = new AbortController();
    const cancel = () => controller.abort(signal.reason);
    signal.addEventListener('abort', cancel);
    requests.add(controller);
    try {
      const result = await task(controller.signal);
      controller.signal.throwIfAborted();
      return result;
    } finally {
      signal.removeEventListener('abort', cancel);
      requests.delete(controller);
    }
  }

  const {lyrics, playlists} = source;
  const value: MusicSource = {
    ...source,
    search(query, options) {
      return run(options.signal, (signal) => source.search(query, {...options, signal}));
    },
    resolve(trackId, options) {
      return run(options.signal, (signal) => source.resolve(trackId, {...options, signal}));
    },
    lyrics: lyrics
      ? (trackId, {signal}) =>
          run(signal, (request) => lyrics.call(source, trackId, {signal: request}))
      : undefined,
    playlists: playlists && {
      list: ({signal}) => run(signal, (request) => playlists.list({signal: request})),
      tracks: (id, {signal}) => run(signal, (request) => playlists.tracks(id, {signal: request})),
    },
  };
  return {value, stop};
}

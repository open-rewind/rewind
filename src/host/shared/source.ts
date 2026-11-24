// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import type {MusicSource} from '@openrewind/music';

export function scopeSource(ctx: Context, source: MusicSource): MusicSource {
  const requests = new Set<AbortController>();
  let active = true;
  ctx.effect(() => () => {
    active = false;
    for (const controller of requests) controller.abort();
    requests.clear();
  });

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

  return {
    ...source,
    search(query, options) {
      return run(options.signal, (signal) => source.search(query, {...options, signal}));
    },
    resolve(trackId, options) {
      return run(options.signal, (signal) => source.resolve(trackId, {...options, signal}));
    },
  };
}

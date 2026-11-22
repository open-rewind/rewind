// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';

/** 请求在插件或账号作用域结束时中止，晚到的原生回调不能返回旧结果。 */
export function createRequestScope(ctx: Context) {
  const requests = new Set<AbortController>();
  let active = true;
  let revision = 0;
  function cancel() {
    revision++;
    for (const controller of requests) controller.abort();
    requests.clear();
  }
  ctx.effect(() => () => {
    active = false;
    cancel();
  });
  function check(expected = revision) {
    if (!active || expected !== revision) throw new Error('音源请求作用域已结束');
  }
  async function run<T>(task: (signal: AbortSignal) => Promise<T>, external?: AbortSignal) {
    check();
    external?.throwIfAborted();
    const expected = revision;
    const controller = new AbortController();
    const abort = () => controller.abort(external?.reason);
    external?.addEventListener('abort', abort);
    requests.add(controller);
    const timeout = setTimeout(() => controller.abort(new Error('音源请求超时')), 15000);
    try {
      const result = await task(controller.signal);
      controller.signal.throwIfAborted();
      check(expected);
      return result;
    } finally {
      clearTimeout(timeout);
      external?.removeEventListener('abort', abort);
      requests.delete(controller);
    }
  }
  function guard<T extends object>(api: T, managesScope: readonly PropertyKey[] = []): T {
    return new Proxy(api, {
      get(target, property, receiver) {
        const value: unknown = Reflect.get(target, property, receiver);
        if (typeof value !== 'function' || managesScope.includes(property)) return value;
        return (...args: unknown[]) => {
          check();
          const expected = revision;
          const result: unknown = Reflect.apply(value, target, args);
          if (result instanceof Promise)
            return result.then((resolved) => {
              check(expected);
              return resolved;
            });
          check(expected);
          return result;
        };
      },
    });
  }
  return {run, cancel, check, guard};
}
export type RequestScope = ReturnType<typeof createRequestScope>;

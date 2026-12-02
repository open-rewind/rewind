// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';

/** 请求在插件或账号作用域结束时中止，晚到的原生回调不能返回旧结果。 */
export interface RequestScope {
  run<T>(task: (signal: AbortSignal) => Promise<T>, external?: AbortSignal): Promise<T>;
  cancel(): void;
  check(): void;
  guard<T extends object>(api: T, managesScope?: readonly PropertyKey[]): T;
  withSignal(signal: AbortSignal): RequestScope;
  currentSession(): RequestScope;
}

export function createRequestScope(ctx: Context): RequestScope {
  const lifetime = new AbortController();
  let generation = new AbortController();
  let active = true;
  let revision = 0;
  function cancel() {
    revision++;
    generation.abort();
    generation = new AbortController();
  }
  ctx.effect(() => () => {
    active = false;
    lifetime.abort();
    cancel();
  });

  async function observe<T>(
    task: (signal: AbortSignal) => Promise<T>,
    signals: readonly AbortSignal[],
    timeoutMs?: number,
  ) {
    for (const signal of signals) signal.throwIfAborted();
    const controller = new AbortController();
    const subscriptions = signals.map((signal) => {
      const abort = () => controller.abort(signal.reason);
      signal.addEventListener('abort', abort);
      return () => signal.removeEventListener('abort', abort);
    });
    let rejectOnAbort!: () => void;
    const aborted = new Promise<never>((_resolve, reject) => {
      rejectOnAbort = () => reject(controller.signal.reason);
      controller.signal.addEventListener('abort', rejectOnAbort, {once: true});
    });
    const timeout =
      timeoutMs === undefined
        ? undefined
        : setTimeout(() => controller.abort(new Error('音源请求超时')), timeoutMs);
    try {
      // 原生回调未必能中断，调用方先收到取消，后续网络步骤仍检查同一信号。
      const result = await Promise.race([task(controller.signal), aborted]);
      controller.signal.throwIfAborted();
      return result;
    } finally {
      clearTimeout(timeout);
      controller.signal.removeEventListener('abort', rejectOnAbort);
      subscriptions.forEach((unsubscribe) => unsubscribe());
    }
  }

  function bind(consumers: readonly AbortSignal[]): RequestScope {
    function check(expected = revision) {
      if (!active || expected !== revision) throw new Error('音源请求作用域已结束');
      consumers.forEach((signal) => signal.throwIfAborted());
    }
    async function run<T>(task: (signal: AbortSignal) => Promise<T>, external?: AbortSignal) {
      check();
      const expected = revision;
      const result = await observe(
        task,
        [lifetime.signal, generation.signal, ...consumers, ...(external ? [external] : [])],
        15000,
      );
      check(expected);
      return result;
    }
    function guard<T extends object>(api: T, managesScope: readonly PropertyKey[] = []): T {
      return new Proxy(api, {
        get(target, property, receiver) {
          const value: unknown = Reflect.get(target, property, receiver);
          if (typeof value !== 'function') return value;
          return (...args: unknown[]) => {
            check();
            const expected = revision;
            const manages = managesScope.includes(property);
            const signals = [
              lifetime.signal,
              ...consumers,
              ...(manages ? [] : [generation.signal]),
            ];
            const result: unknown = Reflect.apply(value, target, args);
            if (result instanceof Promise)
              return observe(() => result, signals).then((resolved) => {
                check(manages ? revision : expected);
                return resolved;
              });
            check(manages ? revision : expected);
            return result;
          };
        },
      });
    }
    return {
      run,
      cancel,
      check,
      guard,
      withSignal: (signal) => bind([...consumers, signal]),
      currentSession: () => bind([...consumers, generation.signal]),
    };
  }
  return bind([]);
}

// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';

let context: Context | undefined;
let consumer: AbortController | undefined;

export function getConsumerSignal() {
  if (!consumer) throw new Error('倒带界面插件未运行');
  return consumer.signal;
}

export function isConsumerActive() {
  return !!consumer && !consumer.signal.aborted;
}

export function abortConsumer() {
  consumer?.abort(new Error('倒带界面插件已停用'));
}

export function getContext(): Context {
  if (!context) throw new Error('倒带界面插件未运行');
  return context;
}

export function bindContext(ctx: Context) {
  if (context) throw new Error('倒带界面插件已经运行');
  context = ctx;
  consumer = new AbortController();
  return () => {
    if (context === ctx) {
      abortConsumer();
      context = undefined;
      consumer = undefined;
    }
  };
}

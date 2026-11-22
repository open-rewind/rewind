// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';

let context: Context | undefined;

export function getContext(): Context {
  if (!context) throw new Error('倒带界面插件未运行');
  return context;
}

export function bindContext(ctx: Context) {
  if (context) throw new Error('倒带界面插件已经运行');
  context = ctx;
  return () => {
    if (context === ctx) context = undefined;
  };
}

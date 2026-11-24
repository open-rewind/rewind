// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useLayoutEffect} from 'react';
import type {ViewEntry} from './index';

export function PluginView({entry, params}: {entry: ViewEntry; params?: unknown}) {
  useLayoutEffect(() => entry.ctx.get('ui')?.attach(entry), [entry]);
  const Component = entry.component;
  return <Component ctx={entry.ctx} params={params} />;
}

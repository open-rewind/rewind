// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useLayoutEffect} from 'react';
import type {ViewEntry} from './index';

export function PluginView({entry}: {entry: ViewEntry}) {
  useLayoutEffect(() => entry.ctx.ui.attach(entry), [entry]);
  const Component = entry.component;
  return <Component ctx={entry.ctx} />;
}

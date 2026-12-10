// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import {registerRewindScreen} from '../rewind-ui/navigation/contributions';
import type {OnlineProvider} from './services/providers';
import Video from './Video';
import {registerCatalogSearch} from './search';

export function registerCatalogViews(ctx: Context, api: OnlineProvider) {
  const accepts = (params: unknown) =>
    typeof params === 'object' && params !== null && 'api' in params && params.api === api;
  return [
    ...registerCatalogSearch(ctx, api),
    registerRewindScreen(ctx, 'Video', {title: 'MV', accepts}, Video),
  ];
}

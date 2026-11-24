// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {getContext} from '../../runtime';
import type {OnlineProvider} from '../../../catalog-ui/services/providers';

export const platformSources = {
  netEase: 'org.openrewind.netease',
  qqMusic: 'org.openrewind.qqmusic',
} as const;

export function isPlatformEnabled(provider: OnlineProvider) {
  return getContext().sources.get(platformSources[provider]) !== undefined;
}

export function enabledPlatforms(): OnlineProvider[] {
  return (Object.keys(platformSources) as OnlineProvider[]).filter(isPlatformEnabled);
}

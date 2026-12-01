// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Provider, OnlineProvider} from '../../shared/catalog-ui/services/providers';
import type {TrackFields} from '../../shared/catalog-ui/services/track';
import {onlineProvider} from './trackCapabilities';

export function onlineCollection(
  tracks: readonly TrackFields[],
  fallback: Provider,
): OnlineProvider | undefined {
  if (!tracks.length) return undefined;
  const api = onlineProvider(tracks[0], fallback);
  return api && tracks.every((track) => onlineProvider(track, fallback) === api) ? api : undefined;
}

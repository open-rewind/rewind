// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Track} from './index';

export interface FavoriteRequest {
  accountId: string;
  signal: AbortSignal;
}
export interface SourceFavorites {
  has(track: Track, options: FavoriteRequest): Promise<boolean>;
  set?(track: Track, liked: boolean, options: FavoriteRequest): Promise<void>;
  list(
    options: FavoriteRequest & {offset: number},
  ): Promise<{tracks: readonly Track[]; next?: number}>;
}

// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only

export type CatalogEntityKind = 'singers' | 'albums' | 'playlists' | 'users';
export interface CatalogEntity {
  readonly id: string;
  readonly title: string;
  readonly artwork?: string;
  readonly subtitle?: string;
  readonly page: {readonly id: string; readonly params?: unknown};
}

export interface SourceEntities {
  readonly kinds: readonly CatalogEntityKind[];
  search(
    kind: CatalogEntityKind,
    query: string,
    options: {signal: AbortSignal; offset: number},
  ): Promise<{readonly items: readonly CatalogEntity[]; readonly next?: number}>;
}

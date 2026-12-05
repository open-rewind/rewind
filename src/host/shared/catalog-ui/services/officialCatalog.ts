// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {MusicSource, Track} from '@openrewind/music';
import type {SourceCatalog} from '@openrewind/music/catalog';

export interface OfficialAlbumDetails {
  read(
    id: string,
    signal: AbortSignal,
  ): Promise<{
    tracks: readonly Track[];
    title?: string | null;
    artist?: string | null;
    artwork?: string;
    published?: number | string | null;
    company?: string | null;
    description?: string | null;
  }>;
  favorite?: {
    has(id: string, signal: AbortSignal): Promise<boolean | null>;
    set(id: string, liked: boolean, signal: AbortSignal): Promise<void>;
  };
}

export interface OfficialCatalogSource extends MusicSource {
  readonly catalog: SourceCatalog;
  readonly albumDetails?: OfficialAlbumDetails;
}

export function officialCatalog(source?: MusicSource): SourceCatalog | undefined {
  return (source as OfficialCatalogSource | undefined)?.catalog;
}

export function officialAlbumDetails(source?: MusicSource): OfficialAlbumDetails | undefined {
  return (source as OfficialCatalogSource | undefined)?.albumDetails;
}

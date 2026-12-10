// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Track} from './index';

export interface EntityRef {
  readonly sourceId: string;
  readonly id: string;
}

export interface AlbumRoute extends EntityRef {
  readonly title?: string;
  readonly artwork?: string;
}

export interface UserRoute extends EntityRef {
  readonly title?: string;
  readonly artwork?: string;
  readonly subtitle?: string;
}

export type ArtistRoute = UserRoute;

export interface SourceCollectionFavorite {
  has(id: string, signal: AbortSignal): Promise<boolean | null>;
  set(id: string, liked: boolean, signal: AbortSignal): Promise<void>;
}

export interface ArtistRelease {
  readonly id: string;
  readonly title: string;
  readonly artwork?: string;
  readonly subtitle?: string;
  readonly kind?: 'album' | 'single';
}

export interface SourceArtistDetails {
  read(
    id: string,
    signal: AbortSignal,
  ): Promise<{
    title?: string | null;
    artwork?: string;
    subtitle?: string;
    tracks: readonly Track[];
    webUrl?: string;
  }>;
  albums?(id: string, signal: AbortSignal): Promise<readonly ArtistRelease[]>;
  videos?(id: string, signal: AbortSignal): Promise<readonly CatalogEntity[]>;
  favorite?: SourceCollectionFavorite;
}

export interface CatalogPageTarget {
  readonly id: string;
  readonly params?: unknown;
}

export interface PlaylistRoute extends EntityRef {
  readonly title: string;
  readonly artwork?: string;
  readonly creator?: UserRoute;
  readonly writable?: boolean;
  readonly webUrl?: string;
}

export interface SourceUserDetails {
  read?(
    id: string,
    signal: AbortSignal,
  ): Promise<{
    title?: string | null;
    artwork?: string;
    subtitle?: string;
    actions?: readonly {title: string; page: CatalogPageTarget; subtitle?: string}[];
  }>;
  playlists?(
    id: string,
    signal: AbortSignal,
  ): Promise<
    readonly (CatalogEntity & {
      action?: {title: string; page: CatalogPageTarget};
    })[]
  >;
  webUrl?(id: string): string;
}

export interface SourceAlbumDetails {
  read(
    id: string,
    signal: AbortSignal,
  ): Promise<{
    tracks: readonly Track[];
    title?: string | null;
    artist?: string | null;
    artistPage?: ArtistRoute;
    artwork?: string;
    published?: number | string | null;
    company?: string | null;
    description?: string | null;
    webUrl?: string;
  }>;
  favorite?: SourceCollectionFavorite;
}

export type CatalogEntityKind = 'singers' | 'albums' | 'playlists' | 'users';
export interface CatalogEntity {
  readonly id: string;
  readonly title: string;
  readonly artwork?: string;
  readonly subtitle?: string;
  readonly page: CatalogPageTarget;
}

export interface SourceEntities {
  readonly kinds: readonly CatalogEntityKind[];
  search(
    kind: CatalogEntityKind,
    query: string,
    options: {signal: AbortSignal; offset: number},
  ): Promise<{readonly items: readonly CatalogEntity[]; readonly next?: number}>;
}

// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Registry} from './index';

export interface DiscoveryCard {
  readonly id: string;
  readonly title: string;
  readonly artwork?: string;
  readonly playlistId?: string;
  open(): void;
}

export const discoverySlots = [
  'personalized',
  'charts',
  'popular',
  'new_releases',
  'stations',
  'categories',
] as const;
export type DiscoverySlot = (typeof discoverySlots)[number];

interface DiscoveryEntry {
  readonly id: string;
  readonly sourceId: string;
  readonly title: string;
  readonly order: number;
  readonly requiresAccount?: boolean;
  open(): void;
}

export interface DiscoverySection extends DiscoveryEntry {
  readonly slot: DiscoverySlot;
  load?(signal: AbortSignal): Promise<readonly DiscoveryCard[]>;
}

export interface SourceShortcut extends DiscoveryEntry {
  readonly icon: string;
}

export type DiscoveryContribution = DiscoverySection | SourceShortcut;

declare module 'cordis' {
  interface Context {
    discovery: Registry<DiscoveryContribution>;
  }
}

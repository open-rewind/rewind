// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Registry} from './index';

export interface DiscoveryCard {
  readonly id: string;
  readonly title: string;
  readonly artwork?: string;
  open(): void;
}

export interface DiscoverySection {
  readonly id: string;
  readonly sourceId: string;
  readonly tab: 'home' | 'discover' | 'radio';
  readonly title: string;
  readonly order: number;
  readonly requiresAccount?: boolean;
  readonly featured?: boolean;
  readonly shortcutIcon?: string;
  open(): void;
  load?(signal: AbortSignal): Promise<readonly DiscoveryCard[]>;
}

declare module 'cordis' {
  interface Context {
    discovery: Registry<DiscoverySection>;
  }
}

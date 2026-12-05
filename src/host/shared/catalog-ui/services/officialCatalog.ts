// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {MusicSource} from '@openrewind/music';
import type {SourceCatalog} from '@openrewind/music/catalog';

export interface OfficialCatalogSource extends MusicSource {
  readonly catalog: SourceCatalog;
}

export function officialCatalog(source?: MusicSource): SourceCatalog | undefined {
  return (source as OfficialCatalogSource | undefined)?.catalog;
}

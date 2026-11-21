// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
export interface SourceManifest {
  readonly id: string;
  readonly name: string;
  readonly version: string;
  readonly apiVersion: 1;
  readonly permissions: {readonly mediaHosts: readonly string[]};
}

export interface SourceTrack {
  id: string;
  title: string;
  artists: string[];
  album?: string;
  durationMs?: number;
}

export interface SourcePage {
  tracks: SourceTrack[];
  cursor?: string;
}

/** 每次调用有独立执行上下文。切歌或取消请求时宿主可终止该次执行。 */
export interface MusicSource {
  search(query: string, cursor?: string): SourcePage | Promise<SourcePage>;
  resolve(id: string, highQuality: boolean): string | Promise<string>;
}

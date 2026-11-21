// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
export interface SourceManifest {
  readonly id: string;
  readonly name: string;
  readonly version: string;
  readonly updateRepository?: string;
  readonly requires?: readonly string[];
  readonly migrationSignerSha256?: string;
  readonly pages?: readonly {id: string; title: string; view: 'search' | 'library'}[];
  readonly apiVersion: 1;
  readonly permissions: {
    readonly mediaHosts: readonly string[];
    readonly requestHosts?: readonly string[];
    readonly storage?: boolean;
    readonly session?: boolean;
    readonly references?: boolean;
    readonly localAudio?: boolean;
  };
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

export interface SourceHost {
  readonly localAudio: {search(query: string, cursor?: string): SourcePage};
  get(url: string): Promise<{status: number; text: string}>;
  readonly storage: PluginStorage<string | null>;
  readonly session: PluginStorage<string | null>;
  readonly references: PluginStorage<readonly {plugin: string; id: string}[]>;
}

export interface PluginStorage<T> {
  get(key: string): T;
  set(key: string, value: NonNullable<T>): void;
  delete(key: string): void;
}

/** 每次调用有独立执行上下文。切歌或取消请求时宿主可终止该次执行。 */
export interface MusicSource {
  search(
    query: string,
    cursor: string | undefined,
    host: SourceHost,
  ): SourcePage | Promise<SourcePage>;
  resolve(id: string, highQuality: boolean, host: SourceHost): string | Promise<string>;
}

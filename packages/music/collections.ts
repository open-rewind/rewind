// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
export type CollectionKind = 'artist' | 'album';
export interface SavedCollection {
  readonly id: string;
  readonly title: string;
  readonly artwork?: string;
  readonly byline?: string;
  /** 专辑中的歌曲数，或艺人的专辑数。 */
  readonly count?: number;
  readonly page?: {id: string; params: unknown};
}
export type SavedCollections = (
  kind: CollectionKind,
  options: {offset: number; limit: number; signal: AbortSignal},
) => Promise<
  {signedOut: true} | {signedOut?: false; items: readonly SavedCollection[]; next?: number}
>;
declare module './index' {
  interface MusicSource {
    readonly savedCollections?: SavedCollections;
  }
}

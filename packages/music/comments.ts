// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Track} from './index';

export interface MusicComment {
  readonly id?: string;
  readonly content: string;
  readonly author?: string;
  readonly avatar?: string;
  readonly timestampMs?: number;
  readonly liked?: boolean;
  readonly likes?: number;
  readonly authorPage?: {id: string; params: unknown};
  readonly replies?: readonly MusicComment[];
}
export interface CommentList {
  readonly items: readonly MusicComment[];
  readonly hot?: readonly MusicComment[];
  readonly total: number;
  readonly cursor?: string;
  readonly webUrl?: string;
}
export interface SourceComments {
  list(track: Track, options: {signal: AbortSignal; cursor?: string}): Promise<CommentList>;
  post?(track: Track, text: string, options: {signal: AbortSignal}): Promise<MusicComment>;
  setLiked?(
    track: Track,
    id: string,
    liked: boolean,
    options: {signal: AbortSignal},
  ): Promise<void>;
  readonly maxLength?: number;
}
declare module './index' {
  interface MusicSource {
    readonly comments?: SourceComments;
  }
}

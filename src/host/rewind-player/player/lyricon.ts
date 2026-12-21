// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {LyricRow, PlaybackSnapshot, Track} from '@openrewind/music';
import {NativeModules} from 'react-native';

interface Output {
  readonly supported: boolean;
  sync(
    song: string | null,
    playing: boolean,
    position: number,
    translation: boolean,
  ): Promise<void>;
  stop(): void;
}

const output = NativeModules.RewindLyricon as Output;
export const supportsLyricon = output?.supported;

function words(row?: LyricRow) {
  return row?.words?.map(({text, startMs, endMs}) => ({text, begin: startMs, end: endMs}));
}

function song(track: Track, duration: number | undefined, rows: readonly LyricRow[] | null) {
  const timed = rows?.filter((row) => row.total != null && Number.isFinite(row.total));
  return JSON.stringify({
    id: JSON.stringify([track.ref.sourceId, track.ref.trackId]),
    name: track.title,
    artist: track.artists.join(' / '),
    duration: duration == null ? undefined : Math.round(duration),
    lyrics: timed?.map((row, index) => {
      const next = timed[index + 1]?.total;
      const end = row.endMs ?? (next == null ? duration : next * 1000);
      return {
        begin: Math.round(row.total! * 1000),
        end: end == null ? undefined : Math.round(end),
        text: row.txt,
        words: words(row),
        translation: row.trans?.txt,
        translationWords: words(row.trans),
        secondary: row.background?.map((voice) => voice.txt).join('\n'),
        secondaryWords: row.background?.length === 1 ? words(row.background[0]) : undefined,
        roma: row.romanization,
        isAlignedRight: row.alignment === 'right',
      };
    }),
  });
}

export class LyriconOutput {
  private entryId?: string;
  private rows?: readonly LyricRow[] | null;
  private duration?: number;
  private last?: PlaybackSnapshot;
  private translation?: boolean;

  constructor(private readonly bridge = output) {}

  sync(
    enabled: boolean,
    currentId: string | null | undefined,
    state: PlaybackSnapshot,
    rows: readonly LyricRow[] | null,
    translation: boolean,
  ) {
    const entry = state.entry;
    if (
      !enabled ||
      !this.bridge?.supported ||
      !entry ||
      entry.entryId !== currentId ||
      (state.status !== 'playing' && state.status !== 'paused')
    )
      return this.stop();
    const duration = state.durationMs ?? entry.track.durationMs;
    const changed = this.entryId !== currentId || rows !== this.rows || duration !== this.duration;
    if (
      !changed &&
      this.last?.status === state.status &&
      this.last.positionMs === state.positionMs &&
      this.translation === translation
    )
      return;
    this.entryId = currentId;
    this.rows = rows;
    this.duration = duration;
    this.last = state;
    this.translation = translation;
    return this.bridge.sync(
      changed ? song(entry.track, duration, rows) : null,
      state.status === 'playing',
      state.positionMs,
      translation,
    );
  }

  stop() {
    if (this.entryId == null) return;
    this.entryId = undefined;
    this.rows = undefined;
    this.last = undefined;
    this.bridge.stop();
  }
}

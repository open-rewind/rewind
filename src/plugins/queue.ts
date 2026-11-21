// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {NativeModules} from 'react-native';
import {getTrackKey} from '../services/trackFields';
import type {TrackFields} from '../services/track';
import type {PlayMode} from '../player/types';

export async function queueOrder(
  tracks: readonly TrackFields[],
  mode: PlayMode,
  random: readonly number[],
): Promise<number[]> {
  const native = NativeModules.RewindSources as {queueOrder(input: string): Promise<string>};
  const result: unknown = JSON.parse(
    await native.queueOrder(
      JSON.stringify({keys: tracks.map((track) => getTrackKey(track)), mode, random}),
    ),
  );
  if (
    !Array.isArray(result) ||
    result.length !== tracks.length ||
    new Set(result).size !== tracks.length ||
    result.some((value) => !Number.isInteger(value) || value < 0 || value >= tracks.length)
  )
    throw new Error('队列插件返回了无效的播放顺序');
  return result;
}

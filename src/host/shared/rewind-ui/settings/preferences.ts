// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {storage} from '../storage';
import keys from '../storage/keys';
import {defaultSettings} from './defaults';
import {mergeSettings} from './merge';

export const defaultLyricFontSize = 26;
export async function readLyricFontSize(): Promise<number> {
  try {
    const value = await storage.load<number>({key: keys.lyricFontSize});
    if (!Number.isInteger(value) || value < 1 || value > 36) throw new Error('歌词字号无效');
    return value;
  } catch (error) {
    if (error instanceof Error && error.name === 'NotFoundError') return defaultLyricFontSize;
    throw error;
  }
}

export async function readSettings() {
  try {
    return mergeSettings(await storage.load({key: keys.settings}), defaultSettings);
  } catch (error) {
    if (error instanceof Error && error.name === 'NotFoundError') return defaultSettings;
    throw error;
  }
}

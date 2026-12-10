// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {storage} from '../storage';
import keys from '../storage/keys';
import {defaultSettings} from './defaults';
import {mergeSettings} from './merge';

export const defaultLyricFontSize = 26;

export const appearanceOptions = [
  {value: 'auto', title: '跟随系统'},
  {value: 'light', title: '浅色'},
  {value: 'dark', title: '深色'},
] as const;

export async function readAppearance() {
  try {
    const value = await storage.load({key: keys.appearance});
    const option = appearanceOptions.find((option) => option.value === value);
    if (!option) throw new Error('外观偏好无效');
    return option.value;
  } catch (error) {
    if (error instanceof Error && error.name === 'NotFoundError') return 'auto' as const;
    throw error;
  }
}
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

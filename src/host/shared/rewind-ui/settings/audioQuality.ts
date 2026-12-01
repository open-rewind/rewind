// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {storage} from '../storage';

export type Quality = 'source' | 'standard' | 'high';
export type NetworkQuality = Record<'wifi' | 'cellular' | 'download', Quality>;
export const qualityKey = 'audioQuality';
export const defaultQuality: NetworkQuality = {
  wifi: 'source',
  cellular: 'source',
  download: 'source',
};

export async function readQuality(): Promise<NetworkQuality> {
  try {
    const value = await storage.load<NetworkQuality>({key: qualityKey});
    if (
      !value ||
      !Object.keys(defaultQuality).every((key) =>
        ['source', 'standard', 'high'].includes(value[key as keyof NetworkQuality]),
      )
    )
      throw new Error('音质设置格式无效');
    return value;
  } catch (error) {
    if (error instanceof Error && error.name === 'NotFoundError') return defaultQuality;
    throw error;
  }
}

export async function audioQuality(purpose: 'stream' | 'download') {
  const values = await readQuality();
  let quality = values.download;
  if (purpose === 'stream') {
    quality = values.cellular;
    if (quality !== values.wifi) {
      const {default: NetInfo} = await import('@react-native-community/netinfo');
      const {type} = await NetInfo.fetch();
      if (type === 'wifi' || type === 'ethernet') quality = values.wifi;
    }
  }
  return quality === 'source' ? undefined : quality;
}

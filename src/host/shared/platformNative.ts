// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {NativeModules} from 'react-native';

export interface PlatformCookie {
  name: string;
  value: string;
  domain?: string;
  path?: string;
  expires?: string;
  secure?: boolean;
  httpOnly?: boolean;
}
export const cookies = NativeModules.RewindCookies as {
  get(url: string): Promise<Record<string, PlatformCookie>>;
  set(url: string, cookie: PlatformCookie): Promise<true>;
  clear(url: string): Promise<true>;
};
const crypto = NativeModules.RNCrypto as {
  weapi(data: string): Promise<{params: string; encSecKey: string}>;
  eapi(path: string, data: string): Promise<string>;
  decodeBase64(values: string[]): Promise<string[]>;
};
export const platformCrypto = {
  weapi: (data: Record<string, unknown>) => crypto.weapi(JSON.stringify(data)),
  eapi: (path: string, data: Record<string, unknown>) => crypto.eapi(path, JSON.stringify(data)),
  decodeBase64: (values: string[]) => crypto.decodeBase64(values),
};

export async function clearPlatformCookies(origins: readonly string[]) {
  for (const origin of origins) {
    await cookies.clear(origin);
  }
}

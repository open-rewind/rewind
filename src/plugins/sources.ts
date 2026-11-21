// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {NativeModules} from 'react-native';
import * as z from 'zod/mini';
import type {SourceManifest} from '../../packages/plugin-sdk';
import type {PluginProvider} from '../services/providers';

interface SourceModule {
  pick(): Promise<string | null>;
  list(): Promise<string>;
  inspect(uri: string): Promise<string>;
  install(token: string): Promise<void>;
  invoke(id: string, method: string, args: string, request: string): Promise<string>;
  cancel(request: string): void;
}
const native = NativeModules.RewindSources as SourceModule;
export interface InstalledSource {
  manifest: SourceManifest;
  signer: string;
}
const page = z.object({
  tracks: z
    .array(
      z.object({
        id: z.string().check(z.minLength(1)),
        title: z.string().check(z.minLength(1)),
        artists: z.array(z.string()),
        album: z.optional(z.string()),
        durationMs: z.optional(z.number().check(z.minimum(0))),
      }),
    )
    .check(z.maxLength(500)),
  cursor: z.optional(z.string().check(z.minLength(1))),
});
let nextRequest = 0;
async function invoke(api: PluginProvider, method: string, args: unknown[], signal?: AbortSignal) {
  const request = String(++nextRequest);
  const cancel = () => native.cancel(request);
  if (signal?.aborted) throw new Error('音源请求已取消');
  signal?.addEventListener('abort', cancel);
  try {
    return await native.invoke(api.slice('plugin:'.length), method, JSON.stringify(args), request);
  } finally {
    signal?.removeEventListener('abort', cancel);
  }
}
export async function listSources(): Promise<InstalledSource[]> {
  return JSON.parse(await native.list());
}
export async function pickSource(): Promise<(InstalledSource & {token: string}) | null> {
  const uri = await native.pick();
  return uri ? JSON.parse(await native.inspect(uri)) : null;
}
export const installSource = (token: string) => native.install(token);
export async function searchSource(
  api: PluginProvider,
  query: string,
  cursor?: string,
  signal?: AbortSignal,
) {
  const data = page.parse(
    JSON.parse(await invoke(api, 'search', cursor ? [query, cursor] : [query], signal)),
  );
  return {
    cursor: data.cursor,
    songs: data.tracks.map((track) => ({
      api,
      id: track.id,
      name: track.title,
      artists: track.artists.map((name) => ({name})),
      album: track.album,
      duration: track.durationMs,
    })),
  };
}
export const resolveSource = (
  api: PluginProvider,
  id: string,
  quality: boolean,
  signal?: AbortSignal,
) => invoke(api, 'resolve', [id, quality], signal);

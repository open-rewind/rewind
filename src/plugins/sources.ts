// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {NativeModules} from 'react-native';
import * as z from 'zod/mini';
import type {ExtensionManifest, PluginManifest, SourceManifest} from '../../packages/plugin-sdk';
import type {PluginProvider} from '../services/providers';
import {discoverGithub, findGithubUpdate, readText, type RemoteSource} from './github';
import {registryChanged} from './registryEvents';

interface SourceModule {
  selectRole(id: string): Promise<void>;
  applyDefaults(): Promise<void>;
  pick(): Promise<string | null>;
  list(): Promise<string>;
  catalog(): Promise<string>;
  engineCatalog(): Promise<string>;
  clearSession(id: string): Promise<void>;
  inspectEngine(id: string): Promise<string>;
  inspectBundled(id: string): Promise<string>;
  inspect(uri: string): Promise<string>;
  install(token: string, migrate: boolean, approvedPermissions: string): Promise<void>;
  githubRead(url: string, raw: boolean): Promise<string>;
  inspectRemote(
    name: string,
    text: string,
    origin: string,
    commit: string,
    blob: string,
    expectedId: string,
  ): Promise<string>;
  invoke(id: string, method: string, args: string, request: string): Promise<string>;
  cancel(request: string): void;
}
const native = NativeModules.RewindSources as SourceModule;
export interface InstalledSource {
  active: boolean;
  enabled: boolean;
  manifest: PluginManifest;
  signer: string;
  origin: string;
  commit: string;
  blob: string;
}
export interface Candidate extends Omit<InstalledSource, 'enabled' | 'active'> {
  token: string;
  migrationOrigin?: string;
  previous?: PluginManifest;
  addedPermissions?: Partial<PluginManifest['permissions']> & {systemPermissions?: string[]};
  systemPermissions?: string[];
  before?: string;
  after?: string;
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
async function invoke(id: string, method: string, args: unknown[], signal?: AbortSignal) {
  const request = String(++nextRequest);
  const cancel = () => native.cancel(request);
  if (signal?.aborted) throw new Error('音源请求已取消');
  signal?.addEventListener('abort', cancel);
  try {
    return await native.invoke(id, method, JSON.stringify(args), request);
  } finally {
    signal?.removeEventListener('abort', cancel);
  }
}
export async function listSources(): Promise<InstalledSource[]> {
  return JSON.parse(await native.list());
}
export const applyDefaults = () => native.applyDefaults();
export const clearSession = (id: string) => native.clearSession(id);
const accountResult = z.object({
  state: z.enum(['signedOut', 'authorized', 'confirm', 'expired', 'waiting']),
  key: z.optional(z.string().check(z.minLength(1), z.maxLength(1024))),
  url: z.optional(z.string().check(z.maxLength(2048))),
});
export async function sourceAccount(
  id: string,
  action: 'status' | 'begin' | 'poll',
  key?: string,
  signal?: AbortSignal,
) {
  return accountResult.parse(
    JSON.parse(await invoke(id, 'account', key ? [action, key] : [action], signal)),
  );
}
export async function catalogSources(): Promise<SourceManifest[]> {
  return JSON.parse(await native.catalog());
}
export async function engineCatalog(): Promise<{id: string; name: string}[]> {
  return JSON.parse(await native.engineCatalog());
}
export async function inspectEngine(id: string): Promise<Candidate> {
  return JSON.parse(await native.inspectEngine(id));
}
export async function inspectBundled(id: string): Promise<Candidate> {
  return JSON.parse(await native.inspectBundled(id));
}
export async function pickSource(): Promise<Candidate | null> {
  const uri = await native.pick();
  return uri ? JSON.parse(await native.inspect(uri)) : null;
}
const readGithub = async (url: string, raw = false): Promise<{status: number; text: string}> =>
  JSON.parse(await native.githubRead(url, raw));
export const discover = (url: string) => discoverGithub(url, readGithub);
export async function inspectRemote(entry: RemoteSource, expectedId?: string): Promise<Candidate> {
  const text = await readText(readGithub, entry.url, entry.kind === 'ts');
  const candidate: Candidate = JSON.parse(
    await native.inspectRemote(
      'source.' + entry.kind,
      text,
      entry.origin,
      entry.commit || '',
      entry.blob || '',
      expectedId || entry.id || '',
    ),
  );
  if (entry.version && candidate.manifest.version !== entry.version)
    throw new Error('签名包版本与索引不符');
  return candidate;
}
export const availableUpdate = (source: InstalledSource) => findGithubUpdate(source, discover);
export function changes(before: string, after: string) {
  const oldLines = before.split('\n'),
    newLines = after.split('\n');
  let first = 0,
    endOld = oldLines.length,
    endNew = newLines.length;
  while (first < endOld && first < endNew && oldLines[first] === newLines[first]) first++;
  while (endOld > first && endNew > first && oldLines[endOld - 1] === newLines[endNew - 1]) {
    endOld--;
    endNew--;
  }
  return [
    ...oldLines.slice(first, endOld).map((line) => '- ' + line),
    ...newLines.slice(first, endNew).map((line) => '+ ' + line),
  ].join('\n');
}
export const installSource = (
  candidate: Candidate,
  approvedPermissions: Candidate['addedPermissions'],
) =>
  native
    .install(
      candidate.token,
      Boolean(candidate.migrationOrigin),
      JSON.stringify(approvedPermissions ?? {}),
    )
    .then(registryChanged);
export const selectRole = (id: string) => native.selectRole(id).then(registryChanged);
export async function searchSource(
  api: PluginProvider,
  query: string,
  cursor?: string,
  signal?: AbortSignal,
) {
  const data = page.parse(
    JSON.parse(
      await invoke(
        api.slice('plugin:'.length),
        'search',
        cursor ? [query, cursor] : [query],
        signal,
      ),
    ),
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
) => invoke(api.slice('plugin:'.length), 'resolve', [id, quality], signal);

export const invokeExtension = (
  manifest: ExtensionManifest,
  pageId: string,
  actionId: string | undefined,
  signal: AbortSignal,
) =>
  invoke(
    manifest.id,
    actionId ? 'action' : 'page',
    [actionId ? {pageId, actionId} : pageId, manifest.version],
    signal,
  );

export const invokeSlotAction = (
  contributor: ExtensionManifest,
  actionId: string,
  owner: ExtensionManifest,
  signal: AbortSignal,
) => invoke(contributor.id, 'slotAction', [actionId, contributor.version, owner.version], signal);

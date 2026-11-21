// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {NativeModules} from 'react-native';
import {storage} from '../storage';
import keys from '../storage/keys';
import {
  playlistOwners,
  readDocument,
  writeDocument,
  deleteDocument,
} from '../storage/playlistFiles';
import type {SavedQueue, SearchHistoryEntry} from '../storage/models';
import {sourceFilter} from './cleanup';
import {registryChanged} from './registryEvents';
import type {Provider} from '../services/providers';
import {extensions} from './runtime/extensions';

const native = NativeModules.RewindSources as {
  removalPlan(id: string): Promise<string>;
  beginRemoval(id: string, confirmed: string): Promise<void>;
  pendingRemoval(): Promise<string>;
  finishRemoval(confirmed: string): Promise<void>;
  beginExtensionRemoval(id: string, confirmed: string): Promise<void>;
  finishExtensionRemoval(confirmed: string): Promise<void>;
  setEnabled(id: string, enabled: boolean): Promise<void>;
};
export const removalPlan = async (id: string): Promise<string[]> =>
  JSON.parse(await native.removalPlan(id));
export const beginRemoval = (id: string, plan: string[]) =>
  native.beginRemoval(id, JSON.stringify(plan));
export const setEnabled = (id: string, enabled: boolean) =>
  native.setEnabled(id, enabled).then(registryChanged);
const liveRemoval = new Set<string>();
export async function pendingRemoval(): Promise<string[]> {
  const ids: string[] = JSON.parse(await native.pendingRemoval());
  return ids.filter((id) => !liveRemoval.has(id));
}

export async function unloadExtensions(id: string, plan: string[]) {
  if (plan.some((owner) => liveRemoval.has(owner))) throw new Error('插件正在卸载');
  plan.forEach((owner) => liveRemoval.add(owner));
  try {
    const confirmed = JSON.stringify(plan);
    await native.beginExtensionRemoval(id, confirmed);
    const withdrawn = extensions.withdraw(plan);
    registryChanged();
    await withdrawn;
    await native.finishExtensionRemoval(confirmed);
  } finally {
    plan.forEach((owner) => liveRemoval.delete(owner));
  }
}

async function load<T>(key: string): Promise<T | undefined> {
  try {
    return await storage.load<T>({key});
  } catch (error) {
    if (error instanceof Error && error.name === 'NotFoundError') return;
    throw error;
  }
}

// 启动阶段执行，页面和播放器尚未挂载。每个写入可在下次启动按同一组标识重做。
export async function resumeRemoval() {
  const ids = await pendingRemoval();
  if (!ids.length) return;
  const filter = sourceFilter(ids);
  for (const owner of await playlistOwners()) {
    if (ids.includes(owner)) {
      await deleteDocument(owner);
      continue;
    }
    const document = await readDocument(owner);
    if (!document) continue;
    let changed = false;
    for (const list of document.playlists) {
      const tracks = list.tracks.filter(filter.keep);
      if (tracks.length !== list.tracks.length) {
        list.tracks = tracks;
        changed = true;
      }
    }
    if (changed) await writeDocument(owner, document);
  }
  const queue = await load<SavedQueue>(keys.lastPlayedTracks);
  if (queue) {
    const next = ids.includes(queue.owner || 'org.openrewind.queue')
      ? {queue: null, resetTime: true}
      : filter.queue(queue);
    if (next.resetTime) await storage.save({key: keys.lastPlayedTime, data: 0});
    if (!next.queue) await storage.remove({key: keys.lastPlayedTracks});
    else if (next.queue !== queue)
      await storage.save({key: keys.lastPlayedTracks, data: next.queue});
  }
  for (const key of [
    keys.lastPlayedSong,
    keys.musicHistory,
    keys.userInfo,
    keys.playlist,
    keys.likelist,
  ]) {
    const values = await load<Record<string, unknown>>(key);
    if (!values) continue;
    const entries = Object.entries(values).filter(([provider]) =>
      filter.keepProvider(provider as Provider),
    );
    if (entries.length !== Object.keys(values).length)
      await storage.save({key, data: Object.fromEntries(entries)});
  }
  const history = await load<SearchHistoryEntry[]>(keys.searchHistory);
  if (history) {
    const keep = history.filter((entry) => filter.keepProvider(entry.api));
    if (keep.length !== history.length) await storage.save({key: keys.searchHistory, data: keep});
  }
  await native.finishRemoval(JSON.stringify(ids));
}

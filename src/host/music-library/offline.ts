// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import type {Track, TrackRef} from '@openrewind/music';
import BlobUtil from 'react-native-blob-util';
import {trackKey} from './index';

const directory = () => BlobUtil.fs.dirs.DocumentDir + '/offline-music';
const filenamePattern = /^audio-\d+-\d+$/;
export const name = 'org.openrewind.offline-music';
export const inject = ['musicLibrary', 'sources'];
interface OfflineMusic {
  subscribe(listener: () => void): () => void;
  pending(ref: TrackRef): boolean;
  uri(ref: TrackRef): string | undefined;
  save(track: Track): Promise<void>;
  cancel(ref: TrackRef): void;
  remove(track: Track): Promise<void>;
  albumPending(id: string): boolean;
  saveAlbum(id: string, tracks: readonly Track[]): Promise<void>;
  cancelAlbum(id: string): void;
}
declare module 'cordis' {
  interface Context {
    offlineMusic: OfflineMusic;
  }
}

export async function apply(ctx: Context) {
  const fs = BlobUtil.fs;
  const root = directory();
  if (!(await fs.isDir(root))) await fs.mkdir(root);
  const files = new Set(await fs.ls(root));
  const retained = new Set<string>();
  for (const {track, offlineFile} of ctx.musicLibrary.snapshot()) {
    if (!offlineFile) continue;
    if (filenamePattern.test(offlineFile) && files.has(offlineFile)) retained.add(offlineFile);
    else await ctx.musicLibrary.setOfflineFile(track);
  }
  // 进程在下载或提交索引期间退出时，回收这个专用目录中未提交的文件。
  for (const file of files) {
    if (filenamePattern.test(file) && !retained.has(file)) await fs.unlink(root + '/' + file);
  }
  const jobs = new Map<string, {abort: AbortController; done: Promise<void>; finish(): void}>();
  const listeners = new Set<() => void>();
  let sequence = 0;
  const notify = () => listeners.forEach((listener) => listener());
  const begin = (key: string) => {
    const abort = new AbortController();
    let end!: () => void;
    const done = new Promise<void>((resolve) => {
      end = resolve;
    });
    const job = {
      abort,
      done,
      finish() {
        jobs.delete(key);
        end();
        notify();
      },
    };
    jobs.set(key, job);
    notify();
    return job;
  };
  ctx.effect(() => async () => {
    const active = [...jobs.values()];
    for (const job of active) job.abort.abort();
    await Promise.all(active.map((job) => job.done));
  });
  const service: OfflineMusic = {
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    pending: (ref) => jobs.has(trackKey(ref)),
    uri(ref) {
      const file = ctx.musicLibrary.entry(ref)?.offlineFile;
      return file && filenamePattern.test(file) ? 'file://' + root + '/' + file : undefined;
    },
    cancel(ref) {
      jobs.get(trackKey(ref))?.abort.abort();
    },
    albumPending: (id) => jobs.has('album:' + id),
    cancelAlbum(id) {
      jobs.get('album:' + id)?.abort.abort();
    },
    async saveAlbum(id, tracks) {
      const key = 'album:' + id;
      const existing = jobs.get(key);
      if (existing) return existing.done;
      const batch = begin(key);
      const signal = batch.abort.signal;
      try {
        for (const track of tracks) {
          if (signal.aborted) break;
          if (service.uri(track.ref)) continue;
          const active = jobs.get(trackKey(track.ref));
          if (active) {
            // 单曲已在其他页面下载，取消专辑时保留先前任务。
            let release!: () => void;
            const cancelled = new Promise<void>((resolve) => {
              release = resolve;
            });
            signal.addEventListener('abort', release);
            try {
              await Promise.race([active.done, cancelled]);
            } finally {
              signal.removeEventListener('abort', release);
            }
          } else {
            const cancel = () => service.cancel(track.ref);
            signal.addEventListener('abort', cancel);
            try {
              await service.save(track);
            } finally {
              signal.removeEventListener('abort', cancel);
            }
          }
          if (!signal.aborted && !service.uri(track.ref))
            throw new Error('歌曲下载未完成：' + track.title);
        }
      } finally {
        batch.finish();
      }
    },
    async save(track) {
      const key = trackKey(track.ref);
      if (jobs.has(key) || ctx.musicLibrary.entry(track.ref)?.offlineFile) return;
      const source = ctx.sources.get(track.ref.sourceId);
      if (!source?.trackActions?.includes('download')) throw new Error('音源未提供下载');
      const active = begin(key);
      const job = active.abort;
      let file: string;
      do {
        file = 'audio-' + Date.now() + '-' + ++sequence;
      } while (retained.has(file));
      const path = root + '/' + file;
      try {
        const quality = source.supportsQuality
          ? await ctx.get('rewindUi')?.audioQuality?.('download')
          : undefined;
        const resource = await source.resolve(track.ref.trackId, {signal: job.signal, quality});
        if (job.signal.aborted) return;
        const payload = resource.payload;
        if (
          resource.kind !== 'media.uri' ||
          !payload ||
          typeof payload !== 'object' ||
          !('uri' in payload) ||
          typeof payload.uri !== 'string' ||
          !/^https?:\/\//i.test(payload.uri)
        )
          throw new Error('音源未提供可下载的音频文件');
        const task = BlobUtil.config({path}).fetch('GET', payload.uri);
        const abort = () => {
          task.cancel();
        };
        job.signal.addEventListener('abort', abort);
        try {
          const response = await task;
          if (job.signal.aborted) return;
          const {status, headers} = response.info();
          const type = Object.entries(headers).find(
            ([key]) => key.toLowerCase() === 'content-type',
          )?.[1];
          if (
            status !== 200 ||
            (typeof type === 'string' && /text\/|json|mpegurl/i.test(type)) ||
            Number((await fs.stat(path)).size) <= 0
          )
            throw new Error('未能下载完整音频（HTTP ' + status + '）');
          if (job.signal.aborted) return;
          await ctx.musicLibrary.setOfflineFile(track, file);
          retained.add(file);
        } finally {
          job.signal.removeEventListener('abort', abort);
        }
      } catch (error) {
        if (!job.signal.aborted) throw error;
      } finally {
        try {
          if (!retained.has(file) && (await fs.exists(path))) await fs.unlink(path);
        } finally {
          active.finish();
        }
      }
    },
    async remove(track) {
      const key = trackKey(track.ref);
      const file = ctx.musicLibrary.entry(track.ref)?.offlineFile;
      if (!file || jobs.has(key)) return;
      const active = begin(key);
      try {
        await ctx.musicLibrary.setOfflineFile(track);
        retained.delete(file);
        if (filenamePattern.test(file) && (await fs.exists(root + '/' + file)))
          await fs.unlink(root + '/' + file);
      } finally {
        active.finish();
      }
    },
  };
  ctx.provide('offlineMusic', service);
}

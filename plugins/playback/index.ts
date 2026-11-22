// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {Context, Service} from '@openrewind/core';
import type {
  Dispose,
  MusicSource,
  Playback,
  PlaybackBackend,
  PlaybackSession,
  PlaybackSnapshot,
  QueueEntry,
  Track,
} from '@openrewind/music';

interface Request {
  readonly abort: AbortController;
  readonly entry: QueueEntry;
  readonly source: MusicSource;
  backend?: PlaybackBackend;
  done?: Promise<void>;
}
interface ActiveSession {
  readonly session: PlaybackSession;
  readonly unsubscribe: Dispose;
}

class PlaybackCoordinator extends Service implements Playback {
  private readonly services: Pick<Context, 'queue' | 'sources' | 'backends'>;
  private readonly reportCleanup: (error: unknown) => void;
  private readonly listeners = new Set<() => void>();
  private readonly state: {
    snapshot: PlaybackSnapshot;
    request?: Request;
    active?: ActiveSession;
    release: Promise<void>;
    releaseError?: Error;
    disposed: boolean;
  } = {
    snapshot: {status: 'idle', entry: null, positionMs: 0},
    release: Promise.resolve(),
    disposed: false,
  };

  constructor(ctx: Context) {
    super(ctx, 'playback');
    this.services = {queue: ctx.queue, sources: ctx.sources, backends: ctx.backends};
    this.reportCleanup = (error) => ctx.logger.error('播放会话释放失败', error);
    ctx.queue.subscribe(() => this.queueChanged());
    ctx.sources.subscribe(() => this.registryChanged());
    ctx.backends.subscribe(() => this.registryChanged());
    this.queueChanged();
    ctx.effect(() => () => {
      this.state.disposed = true;
      this.invalidate();
      return this.state.release.then(() => {
        if (this.state.releaseError) throw this.state.releaseError;
      });
    });
  }

  snapshot() {
    return this.state.snapshot;
  }

  subscribe(listener: () => void) {
    return this.ctx.effect(() => {
      this.listeners.add(listener);
      return () => {
        this.listeners.delete(listener);
      };
    });
  }

  private publish(snapshot: PlaybackSnapshot) {
    if (this.state.disposed) return;
    this.state.snapshot = snapshot;
    for (const listener of this.listeners) listener();
  }

  private current() {
    const {entries, currentId} = this.services.queue.snapshot();
    return entries.find(({entryId}) => entryId === currentId) ?? null;
  }

  private invalidate() {
    this.state.request?.abort.abort();
    this.state.request = undefined;
    const active = this.state.active;
    this.state.active = undefined;
    if (active) {
      this.state.release = this.state.release
        .then(async () => {
          try {
            await active.unsubscribe();
          } finally {
            await active.session.dispose();
          }
        })
        .catch((reason: unknown) => {
          const error = reason instanceof Error ? reason : new Error(String(reason));
          this.state.releaseError = error;
          this.reportCleanup(error);
          this.publish({...this.snapshot(), status: 'error', error: error.message});
        });
    }
  }

  private queueChanged() {
    const entry = this.current();
    if (entry?.entryId === this.snapshot().entry?.entryId) return;
    this.invalidate();
    this.publish({status: 'idle', entry, positionMs: 0, durationMs: entry?.track.durationMs});
  }

  private registryChanged() {
    const request = this.state.request;
    if (!request) return;
    const sourceMissing = this.services.sources.get(request.source.id) !== request.source;
    const backendMissing =
      request.backend && this.services.backends.get(request.backend.id) !== request.backend;
    if (!sourceMissing && !backendMissing) return;
    this.invalidate();
    this.publish({
      ...this.snapshot(),
      status: 'unavailable',
      error: sourceMissing ? '音源已停用' : '播放后端已停用',
    });
  }

  private isCurrent(request: Request) {
    return !this.state.disposed && this.state.request === request && !request.abort.signal.aborted;
  }

  private receive(request: Request, session: PlaybackSession) {
    if (!this.isCurrent(request)) return;
    const state = session.snapshot();
    if (state.status === 'error') this.invalidate();
    this.publish({
      ...state,
      status: state.status === 'ready' ? 'paused' : state.status,
      entry: request.entry,
      backendId: request.backend?.id,
    });
    if (state.status === 'ended') {
      if (this.services.queue.next()) void this.play();
    }
  }

  private async start(request: Request) {
    let prepared: PlaybackSession | undefined;
    try {
      await this.state.release;
      if (!this.isCurrent(request)) return;
      if (this.state.releaseError) throw this.state.releaseError;
      const resource = await request.source.resolve(request.entry.track.ref.trackId, {
        signal: request.abort.signal,
      });
      if (!this.isCurrent(request)) return;
      const backend = this.services.backends
        .list()
        .find((candidate) => candidate.supports(resource.kind));
      if (!backend) {
        this.publish({
          ...this.snapshot(),
          status: 'unavailable',
          error: '没有可用的播放后端：' + resource.kind,
        });
        return;
      }
      request.backend = backend;
      prepared = await backend.prepare(resource, {
        signal: request.abort.signal,
        track: request.entry.track,
      });
      if (!this.isCurrent(request)) {
        const stale = prepared;
        prepared = undefined;
        try {
          await stale.dispose();
        } catch (error) {
          this.reportCleanup(error);
        }
        return;
      }
      const session = prepared;
      const unsubscribe = session.subscribe(() => this.receive(request, session));
      this.state.active = {session, unsubscribe};
      prepared = undefined;
      await session.play();
      this.receive(request, session);
    } catch (error) {
      if (prepared) {
        try {
          await prepared.dispose();
        } catch (cleanupError) {
          this.reportCleanup(cleanupError);
        }
      }
      if (!this.isCurrent(request)) return;
      this.invalidate();
      this.publish({
        ...this.snapshot(),
        status: 'error',
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  async playTrack(track: Track) {
    this.services.queue.replace([track]);
    await this.play();
  }

  async play() {
    if (this.state.disposed) return;
    const entry = this.current();
    if (!entry) return;
    if (this.state.active && this.state.request?.entry.entryId === entry.entryId) {
      await this.command((session) => session.play());
      return;
    }
    if (
      this.state.request?.entry.entryId === entry.entryId &&
      this.snapshot().status === 'loading'
    ) {
      await this.state.request.done;
      return;
    }
    this.invalidate();
    const source = this.services.sources.get(entry.track.ref.sourceId);
    if (!source) {
      this.publish({
        status: 'unavailable',
        entry,
        positionMs: 0,
        error: '音源不可用：' + entry.track.ref.sourceId,
      });
      return;
    }
    const request: Request = {entry, source, abort: new AbortController()};
    this.state.request = request;
    this.publish({status: 'loading', entry, positionMs: 0, durationMs: entry.track.durationMs});
    request.done = this.start(request);
    await request.done;
  }

  private async command(run: (session: PlaybackSession) => void | Promise<void>) {
    const request = this.state.request;
    const active = this.state.active;
    if (!request || !active) return;
    try {
      await run(active.session);
      this.receive(request, active.session);
    } catch (error) {
      if (!this.isCurrent(request)) return;
      this.invalidate();
      this.publish({
        ...this.snapshot(),
        status: 'error',
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  async pause() {
    if (this.snapshot().status === 'loading') {
      this.invalidate();
      this.publish({...this.snapshot(), status: 'paused'});
      return;
    }
    await this.command((session) => session.pause());
  }

  async seek(positionMs: number) {
    if (!Number.isFinite(positionMs) || positionMs < 0) throw new Error('播放位置无效');
    await this.command((session) => session.seek(positionMs));
  }

  async next() {
    if (this.services.queue.next()) await this.play();
  }

  async previous() {
    if (this.services.queue.previous()) await this.play();
  }
}

export const manifest = {
  id: 'org.openrewind.playback',
  name: '播放控制',
  version: '1.0.0',
  apiVersion: 3,
} as const;
export const name = manifest.id;
export const inject = ['queue', 'sources', 'backends'];
export function apply(ctx: Context) {
  new PlaybackCoordinator(ctx);
}

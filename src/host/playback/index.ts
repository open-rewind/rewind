// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {Context, Service} from '@openrewind/core';
import {PlaybackSourceError} from '@openrewind/music';
import type {
  Dispose,
  MusicSource,
  Playback,
  PlaybackBackend,
  PlaybackSession,
  PlaybackSnapshot,
  QueueEntry,
  Track,
  TrackRef,
} from '@openrewind/music';

interface Request {
  readonly abort: AbortController;
  entry: QueueEntry;
  replacement?: Track;
  original?: PlaybackSnapshot;
  committing?: boolean;
  readonly source: MusicSource;
  autoplay: boolean;
  readonly positionMs: number;
  quality?: 'standard' | 'high';
  offline?: boolean;
  ended?: boolean;
  ending?: AbortController;
  backend?: PlaybackBackend;
  done?: Promise<void>;
}
interface ActiveSession {
  readonly session: PlaybackSession;
  readonly unsubscribe: Dispose;
}
interface EndedHandler {
  readonly run: (entry: QueueEntry, options: {signal: AbortSignal}) => boolean | Promise<boolean>;
  readonly abort: AbortController;
}

class PlaybackCoordinator extends Service implements Playback {
  private readonly failures = new Map<string, {message: string; account: unknown}>();
  private readonly services: Pick<Context, 'queue' | 'sources' | 'backends'>;
  private readonly reportCleanup: (error: unknown) => void;
  private readonly listeners = new Set<() => void>();
  private readonly endedHandlers = new Set<EndedHandler>();
  private readonly state: {
    snapshot: PlaybackSnapshot;
    request?: Request;
    active?: ActiveSession;
    release: Promise<void>;
    releaseError?: Error;
    disposed: boolean;
    pausedIntent?: boolean;
    sleepAtEnd?: boolean;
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

  onEnded(
    handler: (entry: QueueEntry, options: {signal: AbortSignal}) => boolean | Promise<boolean>,
  ) {
    return this.ctx.effect(() => {
      const owned = {run: handler, abort: new AbortController()};
      this.endedHandlers.add(owned);
      return () => {
        owned.abort.abort();
        this.endedHandlers.delete(owned);
      };
    });
  }

  private publish(snapshot: PlaybackSnapshot) {
    if (this.state.disposed) return;
    if (snapshot.entry) {
      const ref = this.state.request?.replacement?.ref ?? snapshot.entry.track.ref;
      if (snapshot.error && !this.failureFor(ref)) this.rememberFailure(ref, snapshot.error);
      if (snapshot.status === 'playing' || (snapshot.status === 'paused' && this.state.active))
        this.failures.delete(this.key(ref));
    }
    this.state.snapshot = this.state.sleepAtEnd ? {...snapshot, sleepAtEnd: true} : snapshot;
    for (const listener of this.listeners) listener();
  }

  setSleepAtEnd(enabled: boolean) {
    if (enabled && !this.current()) throw new Error('当前没有歌曲');
    this.state.sleepAtEnd = enabled;
    this.publish({...this.snapshot(), sleepAtEnd: enabled});
  }

  private key(ref: TrackRef) {
    return JSON.stringify([ref.sourceId, ref.trackId]);
  }

  private account(ref: TrackRef) {
    return this.ctx.get('catalogAccounts')?.get(ref.sourceId)?.snapshot().loginProfile;
  }

  private rememberFailure(ref: TrackRef, message: string) {
    this.failures.set(this.key(ref), {message, account: this.account(ref)});
  }

  failureFor(ref: TrackRef) {
    const prior = this.failures.get(this.key(ref));
    return prior && prior.account === this.account(ref) ? prior.message : undefined;
  }

  private current() {
    const {entries, currentId} = this.services.queue.snapshot();
    return entries.find(({entryId}) => entryId === currentId) ?? null;
  }

  private invalidate() {
    this.state.request?.ending?.abort();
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
    const request = this.state.request;
    if (entry && request?.committing && request.replacement === entry.track) {
      request.entry = entry;
      request.replacement = undefined;
      this.publish({...this.snapshot(), entry, durationMs: entry.track.durationMs});
      return;
    }
    this.state.sleepAtEnd = false;
    this.failures.clear();
    this.state.pausedIntent = false;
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
      restriction: sourceMissing ? 'source-disabled' : undefined,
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
      quality: request.quality,
      offline: request.offline,
    });
    if (state.status !== 'ended') request.ended = false;
    else if (!request.ended) {
      request.ended = true;
      if (this.state.sleepAtEnd) {
        this.setSleepAtEnd(false);
        this.state.pausedIntent = true;
        this.invalidate();
        this.publish({...this.snapshot(), status: 'paused', positionMs: 0});
      } else void this.advance(request);
    }
  }

  private async advance(request: Request) {
    const abort = new AbortController();
    request.ending = abort;
    const current = () => this.isCurrent(request) && !abort.signal.aborted;
    try {
      for (const handler of this.endedHandlers) {
        const invocation = new AbortController();
        const cancel = () => invocation.abort();
        abort.signal.addEventListener('abort', cancel, {once: true});
        handler.abort.signal.addEventListener('abort', cancel, {once: true});
        try {
          const handled = await handler.run(request.entry, {signal: invocation.signal});
          if (!current() || invocation.signal.aborted || handled) return;
        } catch (error) {
          if (invocation.signal.aborted) return;
          throw error;
        } finally {
          abort.signal.removeEventListener('abort', cancel);
          handler.abort.signal.removeEventListener('abort', cancel);
        }
      }
      if (!current()) return;
      if (this.services.queue.snapshot().repeat === 'one') {
        await this.command(async (active) => {
          await active.seek(0);
          if (current()) await active.play();
        });
      } else await this.next();
    } catch (error) {
      if (!current()) return;
      this.invalidate();
      this.publish({
        ...this.snapshot(),
        status: 'error',
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  private async start(request: Request) {
    let prepared: PlaybackSession | undefined;
    try {
      await this.state.release;
      if (!this.isCurrent(request)) return;
      if (this.state.releaseError) throw this.state.releaseError;
      const track = request.replacement ?? request.entry.track;
      const localUri = this.ctx.get('offlineMusic')?.uri(track.ref);
      request.offline = !!localUri;
      if (!localUri && request.source.supportsQuality && !request.quality)
        request.quality = await this.ctx.get('rewindUi')?.audioQuality?.('stream');
      if (!this.isCurrent(request)) return;
      const resource = localUri
        ? {kind: 'media.uri', payload: {uri: localUri}}
        : await request.source.resolve(track.ref.trackId, {
            signal: request.abort.signal,
            quality: request.quality,
          });
      if (!this.isCurrent(request)) return;
      const backend = this.services.backends
        .list()
        .find((candidate) => candidate.supports(resource.kind));
      if (!backend) {
        if (request.replacement) throw new Error('没有可用的播放后端');
        this.publish({
          ...this.snapshot(),
          status: 'unavailable',
          missingBackendFor: resource.kind,
          error: '没有可用的播放后端：' + resource.kind,
        });
        return;
      }
      request.backend = backend;
      prepared = await backend.prepare(resource, {
        signal: request.abort.signal,
        track,
      });
      if (this.isCurrent(request) && request.replacement) {
        if (request.positionMs) await prepared.seek(request.positionMs);
        const state = prepared.snapshot();
        if (state.status === 'error') throw new Error(state.error ?? '准备播放失败');
      }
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
      const replacing = !!request.replacement;
      if (replacing) {
        request.committing = true;
        this.services.queue.replaceEntry(request.entry.entryId, track);
        request.committing = false;
        request.original = undefined;
      }
      const session = prepared;
      const unsubscribe = session.subscribe(() => this.receive(request, session));
      this.state.active = {session, unsubscribe};
      prepared = undefined;
      if (!replacing && request.positionMs) await session.seek(request.positionMs);
      if (!this.isCurrent(request)) return;
      if (request.autoplay) await session.play();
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
      const message = error instanceof Error ? error.message : String(error);
      const attempted = request.replacement;
      this.invalidate();
      if (attempted) {
        this.rememberFailure(attempted.ref, message);
        const original = request.original!;
        this.publish(original.error ? original : {...original, status: 'paused'});
      } else {
        this.publish({
          ...this.snapshot(),
          status: 'error',
          error: message,
          backendId: request.backend?.id,
          restriction: error instanceof PlaybackSourceError ? error.restriction : undefined,
        });
      }
    }
  }

  async playTrack(track: Track) {
    this.services.queue.replace([track]);
    await this.play();
  }

  async play() {
    if (this.state.disposed) return;
    this.state.pausedIntent = false;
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
      this.state.request.autoplay = true;
      await this.state.request.done;
      return;
    }
    await this.load(true, this.snapshot().positionMs);
  }

  async prepare(positionMs = 0) {
    if (!Number.isFinite(positionMs) || positionMs < 0) throw new Error('播放位置无效');
    await this.load(false, positionMs);
  }

  async setQuality(quality: 'standard' | 'high') {
    const snapshot = this.snapshot();
    const entry = this.current();
    if (
      !entry ||
      !this.services.sources.get(entry.track.ref.sourceId)?.supportsQuality ||
      this.ctx.get('offlineMusic')?.uri(entry.track.ref)
    )
      throw new Error('当前歌曲无法切换音质');
    if (
      this.state.request?.quality === quality &&
      ['playing', 'paused', 'loading'].includes(snapshot.status)
    )
      return;
    await this.load(
      snapshot.status === 'playing' ||
        (snapshot.status === 'loading' && !!this.state.request?.autoplay),
      snapshot.positionMs,
      quality,
    );
  }

  async switchSource(entryId: string, track: Track) {
    const current = this.snapshot();
    if (this.state.disposed || current.entry?.entryId !== entryId) return false;
    const source = this.services.sources.get(track.ref.sourceId);
    if (!source) throw new Error('音源已停用');
    const position =
      track.durationMs && current.positionMs >= track.durationMs ? 0 : current.positionMs;
    await this.load(
      current.status !== 'paused' && !this.state.pausedIntent,
      position,
      undefined,
      track,
    );
    const result = this.snapshot();
    return (
      result.entry?.track === track && (result.status === 'playing' || result.status === 'paused')
    );
  }

  private async load(
    autoplay: boolean,
    positionMs: number,
    quality?: Request['quality'],
    replacement?: Track,
  ) {
    if (this.state.disposed) return;
    const entry = this.current();
    if (!entry) return;
    this.invalidate();
    this.state.pausedIntent = !autoplay;
    const source = this.services.sources.get((replacement ?? entry.track).ref.sourceId);
    if (!source) {
      this.publish({
        status: 'unavailable',
        entry,
        positionMs,
        error: '音源不可用：' + entry.track.ref.sourceId,
        restriction: 'source-disabled',
      });
      return;
    }
    const request: Request = {
      entry,
      replacement,
      original: replacement ? this.snapshot() : undefined,
      source,
      abort: new AbortController(),
      autoplay,
      positionMs,
      quality,
    };
    this.state.request = request;
    this.publish({
      status: 'loading',
      entry,
      positionMs,
      durationMs: entry.track.durationMs,
      quality,
    });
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
    this.state.pausedIntent = true;
    this.state.request?.ending?.abort();
    if (this.snapshot().status === 'loading') {
      this.invalidate();
      this.publish({...this.snapshot(), status: 'paused'});
      return;
    }
    await this.command((session) => session.pause());
  }

  async seek(positionMs: number) {
    if (!Number.isFinite(positionMs) || positionMs < 0) throw new Error('播放位置无效');
    this.state.request?.ending?.abort();
    await this.command((session) => session.seek(positionMs));
  }

  async next() {
    const currentId = this.services.queue.snapshot().currentId;
    if (!this.services.queue.next()) return;
    if (currentId === this.services.queue.snapshot().currentId) await this.seek(0);
    await this.play();
  }

  async previous() {
    const currentId = this.services.queue.snapshot().currentId;
    if (!this.services.queue.previous()) return;
    if (currentId === this.services.queue.snapshot().currentId) await this.seek(0);
    await this.play();
  }

  async stop() {
    this.invalidate();
    this.publish({...this.snapshot(), status: 'paused'});
    await this.state.release;
  }
}

export const name = 'org.openrewind.playback';
export const inject = ['queue', 'sources', 'backends'];
export function apply(ctx: Context) {
  new PlaybackCoordinator(ctx);
}

// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {Context, type Fiber} from 'cordis';
import type {PluginRecord, PluginStatus, PluginManager, PluginManifest} from '@openrewind/core';
import {evaluatePlugin} from './evaluate';

export interface PackageStore {
  catalog(): Promise<readonly PluginManifest[]>;
  installBundled(id: string): Promise<void>;
  list(): Promise<PluginRecord[]>;
  pick(): Promise<string | null>;
  install(uri: string): Promise<void>;
  setEnabled(id: string, enabled: boolean): Promise<void>;
  setConfig(id: string, config: Record<string, unknown>): Promise<void>;
  uninstall(id: string): Promise<void>;
  restoreDefaults(): Promise<void>;
}

export class PluginRuntime implements PluginManager {
  readonly context = new Context();
  private readonly running = new Map<
    string,
    {record: PluginRecord; fiber?: Fiber; error?: string}
  >();
  private readonly listeners = new Set<() => void>();
  private statuses: readonly PluginStatus[] = [];
  private transition: Promise<void> = Promise.resolve();
  private stopped = false;
  private host?: Promise<void>;

  constructor(
    private readonly store: PackageStore,
    private readonly shared: Readonly<Record<string, unknown>>,
    private readonly initializeHost?: (context: Context) => Promise<void>,
  ) {
    this.context.provide('plugins', this);
    this.context.on('internal/status', () => this.changed());
    this.context.on('internal/service', () => this.changed());
  }

  snapshot = () => this.statuses;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  private changed() {
    this.statuses = [...this.running.values()].map(({record, fiber, error}) => ({
      manifest: record.manifest,
      enabled: record.enabled,
      config: record.config,
      error,
      state: !record.enabled
        ? 'disabled'
        : error || fiber?.state === 3
          ? 'failed'
          : fiber?.state === 2
            ? 'active'
            : 'waiting',
    }));
    for (const listener of this.listeners) listener();
  }
  private schedule(task: () => Promise<void>) {
    const result = this.transition.then(task);
    this.transition = result.catch(() => undefined);
    return result;
  }
  private async reconcile(records: PluginRecord[]) {
    if (this.stopped) return;
    const next = new Map(records.map((record) => [record.manifest.id, record]));
    const removed: Promise<void>[] = [];
    for (const [id, current] of this.running) {
      const replacement = next.get(id);
      if (
        replacement?.enabled === current.record.enabled &&
        replacement.code === current.record.code &&
        JSON.stringify(replacement.config) === JSON.stringify(current.record.config)
      )
        continue;
      this.running.delete(id);
      if (current.fiber) removed.push(current.fiber.dispose());
    }
    await Promise.all(removed);
    const pending: Promise<unknown>[] = [];
    for (const record of records) {
      if (this.running.has(record.manifest.id)) continue;
      const current: {record: PluginRecord; fiber?: Fiber; error?: string} = {record};
      this.running.set(record.manifest.id, current);
      if (!record.enabled) continue;
      try {
        const entry = evaluatePlugin(record.code, this.shared);
        const ctx = this.context.extend({pluginId: record.manifest.id});
        current.fiber = ctx.use(entry, record.config);
        pending.push(
          current.fiber.await().catch((error: unknown) => {
            current.error = error instanceof Error ? error.message : String(error);
            console.error(
              '插件启动失败：' + record.manifest.id,
              error instanceof Error ? error.stack : String(error),
            );
          }),
        );
      } catch (error) {
        current.error = error instanceof Error ? error.message : String(error);
        console.error(
          '插件加载失败：' + record.manifest.id,
          error instanceof Error ? error.stack : String(error),
        );
      }
    }
    await Promise.all(pending);
    this.changed();
  }
  start() {
    return this.schedule(async () => {
      await (this.host ??= this.initializeHost?.(this.context) ?? Promise.resolve());
      await this.reconcile(await this.store.list());
    });
  }
  catalog = () => this.store.catalog();
  installBundled = (id: string) =>
    this.schedule(async () => {
      await this.store.installBundled(id);
      await this.reconcile(await this.store.list());
    });
  install = async () => {
    const uri = await this.store.pick();
    if (uri) await this.installUri(uri);
  };
  installUri = (uri: string) =>
    this.schedule(async () => {
      await this.store.install(uri);
      await this.reconcile(await this.store.list());
    });
  setEnabled = (id: string, enabled: boolean) =>
    this.schedule(async () => {
      await this.store.setEnabled(id, enabled);
      await this.reconcile(await this.store.list());
    });
  setConfig = (id: string, config: Record<string, unknown>) =>
    this.schedule(async () => {
      await this.store.setConfig(id, config);
      await this.reconcile(await this.store.list());
    });
  uninstall = (id: string) =>
    this.schedule(async () => {
      const current = this.running.get(id);
      this.running.delete(id);
      await current?.fiber?.dispose();
      await this.store.uninstall(id);
      await this.reconcile(await this.store.list());
    });
  restoreDefaults = () =>
    this.schedule(async () => {
      await this.store.restoreDefaults();
      await this.reconcile(await this.store.list());
    });
  dispose() {
    return this.schedule(async () => {
      this.stopped = true;
      await Promise.all([...this.running.values()].map(({fiber}) => fiber?.dispose()));
      this.running.clear();
      await this.context.fiber.dispose();
      this.changed();
    });
  }
}

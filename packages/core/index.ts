// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {ComponentType} from 'react';
import type {Context} from 'cordis';
export {Context, Service} from 'cordis';
export {PluginView} from './view';

export interface PluginManifest {
  id: string;
  name: string;
  version: string;
  apiVersion: 3;
}

export interface PluginRecord {
  manifest: PluginManifest;
  enabled: boolean;
  code: string;
  config: Record<string, unknown>;
}

export interface PluginStatus {
  manifest: PluginManifest;
  enabled: boolean;
  state: 'active' | 'waiting' | 'disabled' | 'failed';
  error?: string;
  config: Record<string, unknown>;
}

export interface PluginManager {
  catalog(): Promise<readonly PluginManifest[]>;
  installBundled(id: string): Promise<void>;
  snapshot(): readonly PluginStatus[];
  subscribe(listener: () => void): () => void;
  install(): Promise<void>;
  setEnabled(id: string, enabled: boolean): Promise<void>;
  setConfig(id: string, config: Record<string, unknown>): Promise<void>;
  uninstall(id: string): Promise<void>;
  restoreDefaults(): Promise<void>;
}

export interface PluginStorage {
  get<T>(key: string, fallback: T): Promise<T>;
  set(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<void>;
}

export type PluginComponent = ComponentType<{ctx: Context}>;
export interface ViewEntry {
  id: string;
  component: PluginComponent;
  ctx: Context;
}
export interface PageEntry extends ViewEntry {
  title: string;
  order?: number;
}

export interface UserInterface {
  registerRoot(component: PluginComponent): () => Promise<void>;
  registerPage(page: Omit<PageEntry, 'ctx'>): () => Promise<void>;
  declareSlot(name: string): () => Promise<void>;
  registerSlot(slot: string, entry: Omit<ViewEntry, 'ctx'>): () => Promise<void>;
  root(): ViewEntry | undefined;
  pages(): readonly PageEntry[];
  entries(slot: string): readonly ViewEntry[];
  subscribe(listener: () => void): () => void;
  getRevision(): number;
  navigate(id: string): void;
  back(): boolean;
  readonly currentPage: string | undefined;
  /** 渲染器以 layout effect 绑定挂载实例，卸载完成后解除绑定。 */
  attach(entry: ViewEntry): () => void;
}

declare module 'cordis' {
  interface Context {
    pluginId: string;
    ui: UserInterface;
    storage: PluginStorage;
    plugins: PluginManager;
  }
}

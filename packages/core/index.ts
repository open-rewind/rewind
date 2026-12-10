// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {ComponentType} from 'react';
import type {Context} from 'cordis';
export {Context, Service} from 'cordis';
export {PluginView} from './view';
export {DisplayThemeContext} from '../../src/host/shared/rewind-ui/theme/displayThemeContext';

export interface PluginManifest {
  id: string;
  name: string;
  version: string;
  apiVersion: 1;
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

export interface PluginViewProps {
  ctx: Context;
  params?: unknown;
}
export type PluginComponent = ComponentType<PluginViewProps>;
export interface ExtensionPage {
  id: string;
  title: string;
  component: PluginComponent;
  /** 默认列在设置的「音源与插件」页面，详情页可关闭此入口。 */
  entry?: boolean;
}
export interface ExtensionPages {
  register(page: ExtensionPage): () => Promise<void>;
  navigate(id: string, params?: unknown): void;
  back(): boolean;
}
export interface ViewEntry {
  id: string;
  title?: string;
  order?: number;
  component: PluginComponent;
  ctx: Context;
}
export interface PageEntry extends ViewEntry {
  title: string;
  location?: 'menu' | 'settings' | 'account' | 'source' | 'extension' | 'hidden';
  fullScreen?: boolean;
  image?: string;
  route?: {name: string; accepts(params: unknown): boolean};
}
export interface PageInstance {
  readonly key: string;
  readonly page: PageEntry;
  readonly params?: unknown;
}

export interface UserInterface {
  registerPage(page: Omit<PageEntry, 'ctx'>): () => Promise<void>;
  declareSlot(name: string): () => Promise<void>;
  registerSlot(slot: string, entry: Omit<ViewEntry, 'ctx'>): () => Promise<void>;
  pages(location?: PageEntry['location']): readonly PageEntry[];
  selectStack(name: string): void;
  readonly currentStack: string;
  stack(name?: string): readonly PageInstance[];
  /** 同步原生导航的返回操作；过期或不属于当前栈的实例返回 false。 */
  syncStack(keys: readonly string[], name?: string): boolean;
  entries(slot: string): readonly ViewEntry[];
  subscribe(listener: () => void): () => void;
  getRevision(): number;
  navigate(id: string, params?: unknown): void;
  back(): boolean;
  readonly currentPage: string | undefined;
  /** 渲染器以 layout effect 绑定挂载实例，卸载完成后解除绑定。 */
  attach(entry: ViewEntry): () => void;
}

declare module 'cordis' {
  interface Context {
    pluginId: string;
    ui: UserInterface;
    pages: ExtensionPages;
    storage: PluginStorage;
    plugins: PluginManager;
  }
}

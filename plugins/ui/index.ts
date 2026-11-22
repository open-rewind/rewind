// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {
  Context,
  Service,
  type PageEntry,
  type ViewEntry,
  type PluginComponent,
} from '@openrewind/core';

export const manifest = {
  id: 'org.openrewind.ui',
  name: '界面服务',
  version: '1.0.0',
  apiVersion: 3,
} as const;
export const name = manifest.id;

class UiService extends Service {
  private readonly state = {
    revision: 0,
    root: undefined as ViewEntry | undefined,
    pages: new Map<string, PageEntry>(),
    slots: new Map<string, Map<string, ViewEntry>>(),
    declared: new Set<string>(),
    listeners: new Set<() => void>(),
    mounted: new Map<ViewEntry, number>(),
    released: new Map<ViewEntry, {promise: Promise<void>; resolve(): void}>(),
    history: [] as string[],
  };

  constructor(ctx: Context) {
    super(ctx, 'ui');
  }
  private changed() {
    this.state.revision++;
    for (const listener of this.state.listeners) listener();
  }
  private async removed(entry: ViewEntry) {
    let release = this.state.released.get(entry);
    if (!release && this.state.mounted.has(entry)) {
      let complete!: () => void;
      const promise = new Promise<void>((resolve) => {
        complete = resolve;
      });
      this.state.released.set(entry, (release = {promise, resolve: complete}));
    }
    this.changed();
    await release?.promise;
  }
  registerRoot(component: PluginComponent) {
    const entry = {id: this.ctx.pluginId, component, ctx: this.ctx.fiber.ctx};
    return this.ctx.effect(() => {
      if (this.state.root) throw new Error('已有活动应用布局');
      this.state.root = entry;
      this.changed();
      return async () => {
        this.state.root = undefined;
        await this.removed(entry);
      };
    });
  }
  registerPage(page: Omit<PageEntry, 'ctx'>) {
    const entry = {...page, ctx: this.ctx.fiber.ctx};
    return this.ctx.effect(() => {
      if (this.state.pages.has(entry.id)) throw new Error('页面标识重复：' + entry.id);
      this.state.pages.set(entry.id, entry);
      this.changed();
      return async () => {
        this.state.pages.delete(entry.id);
        this.state.history = this.state.history.filter((id) => id !== entry.id);
        await this.removed(entry);
      };
    });
  }
  declareSlot(slot: string) {
    return this.ctx.effect(() => {
      if (this.state.declared.has(slot)) throw new Error('插槽已声明：' + slot);
      this.state.declared.add(slot);
      this.changed();
      return async () => {
        this.state.declared.delete(slot);
        await Promise.all(
          [...(this.state.slots.get(slot)?.values() ?? [])].map((entry) => this.removed(entry)),
        );
        this.changed();
      };
    });
  }
  registerSlot(slot: string, view: Omit<ViewEntry, 'ctx'>) {
    const entry = {...view, ctx: this.ctx.fiber.ctx};
    return this.ctx.effect(() => {
      let entries = this.state.slots.get(slot);
      if (!entries) this.state.slots.set(slot, (entries = new Map()));
      if (entries.has(entry.id)) throw new Error('插槽贡献重复：' + entry.id);
      entries.set(entry.id, entry);
      this.changed();
      return async () => {
        entries.delete(entry.id);
        if (!entries.size) this.state.slots.delete(slot);
        await this.removed(entry);
      };
    });
  }
  root() {
    return this.state.root;
  }
  pages() {
    return [...this.state.pages.values()].sort(
      (left, right) => (left.order ?? 0) - (right.order ?? 0) || left.id.localeCompare(right.id),
    );
  }
  entries(slot: string) {
    return this.state.declared.has(slot) ? [...(this.state.slots.get(slot)?.values() ?? [])] : [];
  }
  subscribe(listener: () => void) {
    this.state.listeners.add(listener);
    return () => {
      this.state.listeners.delete(listener);
    };
  }
  getRevision() {
    return this.state.revision;
  }
  get currentPage() {
    return this.state.history.at(-1) ?? this.pages()[0]?.id;
  }
  navigate(id: string) {
    if (!this.state.pages.has(id)) throw new Error('页面不可用：' + id);
    if (!this.state.history.length && this.currentPage) this.state.history.push(this.currentPage);
    if (this.currentPage !== id) this.state.history.push(id);
    this.changed();
  }
  back() {
    if (this.state.history.length < 2) return false;
    this.state.history.pop();
    this.changed();
    return true;
  }
  attach(entry: ViewEntry) {
    this.state.mounted.set(entry, (this.state.mounted.get(entry) ?? 0) + 1);
    return () => {
      const remaining = (this.state.mounted.get(entry) ?? 1) - 1;
      if (remaining) this.state.mounted.set(entry, remaining);
      else {
        this.state.mounted.delete(entry);
        this.state.released.get(entry)?.resolve();
        this.state.released.delete(entry);
      }
    };
  }
}

export function apply(ctx: Context) {
  ctx.use(UiService);
}

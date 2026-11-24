// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {
  Context,
  Service,
  type PageEntry,
  type PageInstance,
  type ViewEntry,
  type PluginComponent,
  type ExtensionPage,
  type ExtensionPages,
} from '@openrewind/core';

export const name = 'org.openrewind.ui';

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
    history: [] as readonly PageInstance[],
    initial: [] as readonly PageInstance[],
    sequence: 0,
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
        this.state.history = [];
        this.state.initial = [];
        await this.removed(entry);
      };
    });
  }
  registerPage(page: Omit<PageEntry, 'ctx'>) {
    const entry = {...page, location: page.location ?? 'menu', ctx: this.ctx.fiber.ctx};
    return this.ctx.effect(() => {
      if (this.state.pages.has(entry.id)) throw new Error('页面标识重复：' + entry.id);
      this.state.pages.set(entry.id, entry);
      this.changed();
      return async () => {
        this.state.pages.delete(entry.id);
        this.state.history = this.state.history.filter(({page}) => page !== entry);
        this.state.initial = this.state.initial.filter(({page}) => page !== entry);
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
  pages(location?: PageEntry['location']) {
    return [...this.state.pages.values()]
      .filter((page) => location === undefined || page.location === location)
      .sort(
        (left, right) => (left.order ?? 0) - (right.order ?? 0) || left.id.localeCompare(right.id),
      );
  }
  private instance(page: PageEntry, params?: unknown): PageInstance {
    return {key: page.id + ':' + ++this.state.sequence, page, params};
  }
  stack() {
    if (this.state.history.length) return this.state.history;
    const page = this.pages('menu')[0];
    if (this.state.initial[0]?.page !== page)
      this.state.initial = page ? [this.instance(page)] : [];
    return this.state.initial;
  }
  syncStack(keys: readonly string[]) {
    const stack = this.stack();
    if (
      (!keys.length && stack.length > 0) ||
      keys.length > stack.length ||
      keys.some((key, index) => key !== stack[index].key)
    )
      return false;
    if (keys.length !== stack.length) {
      this.state.history = stack.slice(0, keys.length);
      this.changed();
    }
    return true;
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
    return this.stack().at(-1)?.page.id;
  }
  navigate(id: string, params?: unknown) {
    const page = this.state.pages.get(id);
    if (!page) throw new Error('页面不可用：' + id);
    const stack = this.stack();
    if (stack.at(-1)?.page === page && params === undefined) return;
    this.state.history = [...stack, this.instance(page, params)];
    this.changed();
  }
  back() {
    const stack = this.stack();
    if (stack.length < 2) return false;
    this.state.history = stack.slice(0, -1);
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

class ExtensionPageService extends Service implements ExtensionPages {
  constructor(ctx: Context) {
    super(ctx, 'pages');
  }

  private pageId(id: string) {
    if (!/^[a-z][a-z0-9-]*$/.test(id)) throw new Error('扩展页面标识无效：' + id);
    return this.ctx.pluginId + '/' + id;
  }

  register({id, title, component, entry = true}: ExtensionPage) {
    return this.ctx.get('ui')!.registerPage({
      id: this.pageId(id),
      title,
      component,
      location: entry ? 'extension' : 'hidden',
    });
  }

  navigate(id: string, params?: unknown) {
    this.ctx.get('ui')!.navigate(this.pageId(id), params);
  }

  back() {
    return this.ctx.get('ui')!.back();
  }
}

export function apply(ctx: Context) {
  ctx.use(UiService);
  ctx.inject(['ui'], (scope) => {
    scope.use(ExtensionPageService);
  });
}

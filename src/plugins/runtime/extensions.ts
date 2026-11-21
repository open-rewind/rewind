// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {Context, type Fiber} from 'cordis';
import type {
  ExtensionManifest,
  ExtensionPageDeclaration,
  PageSlotAction,
  PageSlotAddress,
} from '../../../packages/plugin-sdk';
import createEmitter from '../../events/Emitter';

export interface InstalledSlotAction {
  manifest: ExtensionManifest;
  action: PageSlotAction;
  signal: AbortSignal;
}

type ActionSlot = Set<InstalledSlotAction>;
const slotKey = ({pluginId, pageId, slotId, version = 1}: PageSlotAddress) =>
  `page-slot/${pluginId}/${pageId}/${slotId}@${version}`;

export function pageSlots(pluginId: string, page: ExtensionPageDeclaration): PageSlotAddress[] {
  return (page.slots ?? []).map((entry) =>
    typeof entry === 'string'
      ? {pluginId, pageId: page.id, slotId: entry}
      : {pluginId, pageId: page.id, slotId: entry.id, version: entry.version},
  );
}

function compareActions(a: InstalledSlotAction, b: InstalledSlotAction) {
  const first = a.manifest.id + '/' + a.action.id;
  const second = b.manifest.id + '/' + b.action.id;
  return first < second ? -1 : first > second ? 1 : 0;
}

export class ExtensionRuntime {
  private readonly context = new Context();
  private readonly installed = new Map<
    string,
    {manifest: ExtensionManifest; fiber: Fiber; available(): boolean}
  >();
  private readonly events = createEmitter<{changed: undefined}>();
  private revision = 0;
  private transition = Promise.resolve();

  reconcile(manifests: readonly ExtensionManifest[]) {
    return this.schedule(() => this.apply(manifests));
  }

  withdraw(ids: readonly string[]) {
    return this.schedule(() =>
      this.apply(
        [...this.installed.values()]
          .map(({manifest}) => manifest)
          .filter(({id}) => !ids.includes(id)),
      ),
    );
  }

  private schedule(apply: () => Promise<void>) {
    const transition = this.transition.then(apply);
    this.transition = transition.catch(() => undefined);
    return transition;
  }

  private async apply(manifests: readonly ExtensionManifest[]) {
    const next = new Map(manifests.map(({id, version}) => [id, version]));
    const disposed: Promise<void>[] = [];
    for (const [id, scope] of this.installed) {
      if (next.get(id) === scope.manifest.version) continue;
      this.installed.delete(id);
      disposed.push(scope.fiber.dispose());
    }
    await Promise.all(disposed);
    const started = [];
    for (const manifest of manifests) {
      const {id} = manifest;
      if (this.installed.has(id)) continue;
      let active = false;
      const fiber = this.context.use({
        name: id,
        inject: [...new Set(manifest.requiresSlots?.map(slotKey))],
        apply: (ctx) => {
          for (const page of manifest.pages) {
            for (const target of pageSlots(id, page)) {
              ctx.provide(slotKey(target), new Set());
            }
          }
          for (const action of manifest.contributes ?? []) {
            const key = slotKey(action.target);
            ctx.inject([key], (bound) => {
              const slot: ActionSlot = bound.get(key);
              const abort = new AbortController();
              const entry = {manifest, action, signal: abort.signal};
              slot.add(entry);
              this.changed();
              return () => {
                abort.abort();
                slot.delete(entry);
                this.changed();
              };
            });
          }
          active = true;
          this.changed();
          return () => {
            active = false;
            this.changed();
          };
        },
      });
      this.installed.set(id, {manifest, fiber, available: () => active});
      started.push(fiber.await());
    }
    await Promise.all(started);
    this.changed();
  }

  private changed() {
    this.revision += 1;
    this.events.emit('changed');
  }

  subscribe = (listener: () => void) => {
    return this.events.addListener('changed', listener).remove;
  };

  getRevision = () => this.revision;

  manifest(id: string) {
    const scope = this.installed.get(id);
    if (scope?.available()) return scope.manifest;
  }

  actions(target: PageSlotAddress): InstalledSlotAction[] {
    const slot: ActionSlot | undefined = this.context.get(slotKey(target));
    return slot ? [...slot].sort(compareActions) : [];
  }

  open(manifest: ExtensionManifest) {
    const scope = this.installed.get(manifest.id);
    if (!scope?.available() || scope.manifest.version !== manifest.version)
      throw new Error('页面扩展已改变');
    const abort = new AbortController();
    const close = scope.fiber.ctx.effect(() => () => abort.abort(), 'page request');
    return {
      signal: abort.signal,
      isCurrent: () =>
        scope.available() && !abort.signal.aborted && this.installed.get(manifest.id) === scope,
      close,
    };
  }
}

export const extensions = new ExtensionRuntime();

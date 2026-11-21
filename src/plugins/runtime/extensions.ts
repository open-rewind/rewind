// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {Context, type Fiber} from 'cordis';
import type {ExtensionManifest} from '../../../packages/plugin-sdk';

export class ExtensionRuntime {
  private readonly context = new Context();
  private readonly installed = new Map<string, {version: string; fiber: Fiber}>();

  async reconcile(manifests: readonly ExtensionManifest[]) {
    const next = new Map(manifests.map(({id, version}) => [id, version]));
    const disposed: Promise<void>[] = [];
    for (const [id, scope] of this.installed) {
      if (next.get(id) === scope.version) continue;
      this.installed.delete(id);
      disposed.push(scope.fiber.dispose());
    }
    for (const {id, version} of manifests) {
      if (this.installed.has(id)) continue;
      const fiber = this.context.use({name: id, apply() {}});
      this.installed.set(id, {version, fiber});
    }
    await Promise.all(disposed);
  }

  open(manifest: ExtensionManifest) {
    const scope = this.installed.get(manifest.id);
    if (scope?.version !== manifest.version) throw new Error('页面扩展已改变');
    const abort = new AbortController();
    const close = scope.fiber.ctx.effect(() => () => abort.abort(), 'page request');
    return {
      signal: abort.signal,
      isCurrent: () => !abort.signal.aborted && this.installed.get(manifest.id) === scope,
      close,
    };
  }
}

export const extensions = new ExtensionRuntime();

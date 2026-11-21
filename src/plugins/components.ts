// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {InstalledSource} from './sources';
import type {PluginManifest} from '../../packages/plugin-sdk';
import type {BuiltinProvider} from '../services/providers';
import {createContext} from 'react';
export interface HostComponents {
  sources?: PluginManifest[];
  queue?: string;
  engine?: string;
  player?: string;
  playlist?: string;
}
export const ComponentsContext = createContext<HostComponents>({});
export function hasBuiltinSource(sources: HostComponents['sources'], api: BuiltinProvider) {
  return (
    sources?.some(
      ({id, role}) => role !== 'extension' && id === 'org.openrewind.' + api.toLowerCase(),
    ) ?? false
  );
}
export function activeComponents(installed: InstalledSource[]) {
  const sources: PluginManifest[] = [];
  const components: HostComponents = {sources};
  for (const {active, enabled, manifest} of installed) {
    if (!enabled) continue;
    if (!manifest.role || manifest.role === 'source' || manifest.role === 'extension') {
      sources.push(manifest);
    } else if (active) {
      components[manifest.role] = manifest.id;
    }
  }
  return components;
}

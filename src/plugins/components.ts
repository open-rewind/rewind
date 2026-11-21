// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {InstalledSource} from './sources';
import type {SourceManifest} from '../../packages/plugin-sdk';
import type {BuiltinProvider} from '../services/providers';
import {createContext} from 'react';
export interface HostComponents {
  sources?: SourceManifest[];
  queue?: string;
  engine?: string;
  player?: string;
  playlist?: string;
}
export const ComponentsContext = createContext<HostComponents>({});
export function hasBuiltinSource(sources: HostComponents['sources'], api: BuiltinProvider) {
  return sources?.some(({id}) => id === 'org.openrewind.' + api.toLowerCase()) ?? false;
}
export function activeComponents(installed: InstalledSource[]) {
  const sources: SourceManifest[] = [];
  const components: HostComponents = {sources};
  for (const {active, enabled, manifest} of installed) {
    if (enabled && (!manifest.role || manifest.role === 'source')) sources.push(manifest);
    if (active && enabled && manifest.role && manifest.role !== 'source')
      components[manifest.role] = manifest.id;
  }
  return components;
}

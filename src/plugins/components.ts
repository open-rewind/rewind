// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {InstalledSource} from './sources';
import {createContext} from 'react';
export interface HostComponents {
  queue?: string;
  engine?: string;
  player?: string;
  playlist?: string;
}
export const ComponentsContext = createContext<HostComponents>({});
export function activeComponents(installed: InstalledSource[]) {
  const components: HostComponents = {};
  for (const {active, enabled, manifest} of installed) {
    if (active && enabled && manifest.role && manifest.role !== 'source')
      components[manifest.role] = manifest.id;
  }
  return components;
}

// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {QueuePlugin, SourceManifest} from '../../packages/plugin-sdk';
export const manifest = {
  id: 'org.openrewind.queue',
  role: 'queue',
  name: '播放队列',
  apiVersion: 1,
  version: '1.0.0',
  permissions: {mediaHosts: []},
} as const satisfies SourceManifest;

export default {
  order({keys, mode, random}) {
    return mode === 'random' ? [...random] : keys.map((_, index) => index);
  },
} satisfies QueuePlugin;

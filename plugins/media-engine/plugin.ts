// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {SourceManifest} from '../../packages/plugin-sdk';
export const manifest = {
  id: 'org.openrewind.media-engine',
  name: 'Media3 播放引擎',
  role: 'engine',
  component: 'media3',
  version: '1.0.0',
  apiVersion: 1,
  permissions: {mediaHosts: []},
} as const satisfies SourceManifest;

// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {SourceManifest} from '../../packages/plugin-sdk';
export const manifest = {
  id: 'org.openrewind.player',
  name: '基础播放界面',
  role: 'player',
  component: 'player-controls',
  version: '1.0.0',
  apiVersion: 1,
  permissions: {mediaHosts: []},
} as const satisfies SourceManifest;

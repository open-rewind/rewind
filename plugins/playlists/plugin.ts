// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {SourceManifest} from '../../packages/plugin-sdk';
export const manifest = {
  id: 'org.openrewind.playlists',
  name: '本地歌单',
  role: 'playlist',
  component: 'local-playlists',
  version: '1.0.0',
  apiVersion: 1,
  permissions: {mediaHosts: [], references: true},
} as const satisfies SourceManifest;

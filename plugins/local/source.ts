// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {MusicSource, SourceManifest} from '../../packages/plugin-sdk';

export const manifest = {
  id: 'org.openrewind.local',
  name: '本地音源',
  version: '1.0.0',
  apiVersion: 1,
  pages: [{id: 'library', title: '本地音乐库', view: 'library'}],
  permissions: {mediaHosts: [], localAudio: true},
} as const satisfies SourceManifest;

export default {
  search(query, cursor, host) {
    return host.localAudio.search(query, cursor);
  },
  resolve(id) {
    return 'local-audio:' + id;
  },
} satisfies MusicSource;

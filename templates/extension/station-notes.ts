// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {ExtensionManifest, ExtensionPlugin} from '@openrewind/plugin-sdk';

export const manifest = {
  id: 'org.openrewind.station-notes',
  role: 'extension',
  name: '电台笔记',
  version: '1.1.0',
  apiVersion: 2,
  permissions: {mediaHosts: [], storage: true},
  pages: [{id: 'notes', title: '电台笔记'}],
  contributes: [
    {
      id: 'remember',
      title: '记录本次收听',
      target: {
        pluginId: 'org.openrewind.station-sample',
        pageId: 'stations',
        slotId: 'station-actions',
        version: 2,
      },
    },
  ],
} as const satisfies ExtensionManifest;

export default {
  page(_id, {storage}) {
    return {text: storage.get('note') ?? '暂无收听记录'};
  },
  slotAction(actionId, {storage}) {
    if (actionId !== 'remember') throw new Error('未知笔记操作');
    storage.set('note', '已记录深夜电台');
    return '已记录深夜电台';
  },
} satisfies ExtensionPlugin;

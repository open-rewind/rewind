// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {ExtensionManifest, ExtensionPlugin, ExtensionView} from '@openrewind/plugin-sdk';

export const manifest = {
  id: 'org.openrewind.station-sample',
  role: 'extension',
  name: '独立电台',
  version: '1.2.0',
  apiVersion: 2,
  permissions: {mediaHosts: [], storage: true},
  pages: [
    {
      id: 'stations',
      title: '电台目录',
      actions: ['favorite'],
      slots: [{id: 'station-actions', version: 2}],
    },
  ],
} as const satisfies ExtensionManifest;

function stations(favorite: boolean): ExtensionView {
  return {
    text: favorite ? '深夜电台已收藏' : '深夜电台',
    actions: [{id: 'favorite', title: favorite ? '取消收藏' : '收藏电台'}],
  };
}

export default {
  page(_id, {storage}) {
    return stations(storage.get('favorite') === 'yes');
  },
  action({actionId}, {storage}) {
    if (actionId !== 'favorite') throw new Error('未知电台操作');
    const favorite = storage.get('favorite') !== 'yes';
    if (favorite) storage.set('favorite', 'yes');
    else storage.delete('favorite');
    return stations(favorite);
  },
} satisfies ExtensionPlugin;

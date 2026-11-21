// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {ExtensionManifest, ExtensionPlugin, ExtensionView} from '@openrewind/plugin-sdk';

export const manifest = {
  id: 'org.openrewind.station-sample',
  role: 'extension',
  name: '独立电台',
  version: '1.3.0',
  apiVersion: 2,
  permissions: {mediaHosts: [], storage: true},
  pages: [
    {
      id: 'stations',
      title: '电台目录',
      actions: ['favorite'],
      slots: [{id: 'station-actions', version: 2}],
    },
    {id: 'daytime-station', title: '日间电台', entry: false},
    {id: 'station-detail', title: '深夜电台', entry: false},
  ],
} as const satisfies ExtensionManifest;

function stations(favorite: boolean): ExtensionView {
  return {
    text: favorite ? '深夜电台已收藏' : '深夜电台',
    actions: [{id: 'favorite', title: favorite ? '取消收藏' : '收藏电台'}],
    sections: [
      {
        id: 'daytime',
        title: '白天',
        links: [{id: 'daytime', title: '日间电台', pageId: 'daytime-station'}],
      },
      {
        id: 'night',
        title: '夜间',
        links: [{id: 'night', title: '深夜电台', pageId: 'station-detail'}],
      },
    ],
  };
}

export default {
  page(id, {storage}) {
    if (id === 'daytime-station') return {text: '日间节目 · 音乐访谈'};
    if (id === 'station-detail') return {text: '深夜节目 · 爵士与即兴'};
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

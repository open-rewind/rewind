// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {MusicSource, SourceManifest} from '@openrewind/plugin-sdk';

export const manifest = {
  id: 'org.openrewind.media-sample',
  name: 'Media3 示例音源',
  version: '1.0.0',
  apiVersion: 1,
  permissions: {mediaHosts: ['storage.googleapis.com']},
} as const satisfies SourceManifest;

const track = {id: 'jazz', title: 'Jazz in Paris', artists: ['Media Right Productions']};

export default {
  search(query, cursor) {
    const matches = (track.title + ' ' + track.artists.join(' '))
      .toLowerCase()
      .includes(query.trim().toLowerCase());
    return {tracks: !cursor && matches ? [track] : []};
  },
  resolve(id) {
    if (id !== track.id) throw new Error('未知曲目');
    return 'https://storage.googleapis.com/exoplayer-test-media-0/Jazz_In_Paris.mp3';
  },
} satisfies MusicSource;

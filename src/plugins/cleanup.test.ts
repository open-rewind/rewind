// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {sourceFilter} from './cleanup';
import type {TrackFields} from '../services/track';
test('卸载来源后保留混合队列次序及当前曲目，当前项被删除则重置进度', () => {
  const a: TrackFields = {id: '1', api: 'plugin:tests.first'};
  const b: TrackFields = {id: '1', api: 'plugin:tests.second'};
  const c: TrackFields = {id: '1', api: 'local'};
  const filter = sourceFilter(['tests.first']);
  const queue = {tracks: [b, a, c, a], index: 2, api: c.api!};
  expect(filter.queue(queue)).toEqual({
    queue: {tracks: [b, c], index: 1, api: 'local'},
    resetTime: false,
  });
  expect(filter.queue({...queue, index: 1}).resetTime).toBe(true);
  expect(filter.queue({...queue, tracks: [a]}).queue).toBeNull();
});

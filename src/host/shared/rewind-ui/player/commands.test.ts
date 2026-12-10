import {Context} from '@openrewind/core';
import {jest} from '@jest/globals';
import * as queue from '../../../queue';
import {bindContext} from '../runtime';
import {playTracks, insertTracks, clearQueue, subscribePlaybackEvent} from './commands';

test('界面未挂载播放器时，播放、插入和清空仍写入服务队列', async () => {
  const ctx = new Context();
  await ctx.use(queue).await();
  const play = jest.fn(async () => {});
  ctx.provide('playback', {play});
  const unbind = bindContext(ctx);
  const events: unknown[] = [];
  const subscription = subscribePlaybackEvent('Player', (command) => events.push(command));
  const inserted = jest.fn();
  try {
    const first = {id: 1, name: '一'};
    const second = {songmid: 'm2', name: '二'};
    await playTracks({song: first, tracks: [first], index: 0, api: 'netEase'});
    await insertTracks({tracks: [second], api: 'qqMusic', onInserted: inserted});
    expect(ctx.queue.snapshot().entries.map(({track}) => track.ref)).toEqual([
      {sourceId: 'org.openrewind.netease', trackId: '1'},
      {sourceId: 'org.openrewind.qqmusic', trackId: 'm2'},
    ]);
    expect(play).toHaveBeenCalledTimes(1);
    expect(inserted).toHaveBeenCalledTimes(1);
    await insertTracks({tracks: [], onInserted: inserted});
    expect(inserted).toHaveBeenCalledTimes(1);
    await clearQueue();
    expect(ctx.queue.snapshot().entries).toEqual([]);
    expect(events).toHaveLength(2);
  } finally {
    subscription.remove();
    unbind();
    await ctx.fiber.dispose();
  }
});

test('播放整张专辑按目录顺序一次替换随机队列', async () => {
  const ctx = new Context();
  await ctx.use(queue).await();
  ctx.provide('playback', {play: jest.fn(async () => {})});
  const unbind = bindContext(ctx);
  ctx.queue.setShuffle(true);
  const changed = jest.fn();
  const dispose = ctx.queue.subscribe(changed);
  try {
    const tracks = [
      {id: 21, name: '第一首'},
      {id: 7, name: '第二首'},
      {id: 19, name: '第三首'},
    ];
    await playTracks({song: tracks[0], tracks, index: 0, api: 'netEase', shuffle: false});
    const {entries, order, shuffle, currentId} = ctx.queue.snapshot();
    expect(shuffle).toBe(false);
    expect(entries.map(({track}) => track.ref.trackId)).toEqual(['21', '7', '19']);
    expect(order).toEqual(entries.map(({entryId}) => entryId));
    expect(currentId).toBe(entries[0].entryId);
    expect(changed).toHaveBeenCalledTimes(1);
  } finally {
    await dispose();
    unbind();
    await ctx.fiber.dispose();
  }
});

import createEmitter from '../events/Emitter';
import type {Context} from '@openrewind/core';
import type {Track} from '@openrewind/music';
import {getContext} from '../runtime';
import {toTrack, type RewindTrack} from '../../catalog-ui/services/cordisTracks';
import type {PlaybackEvents} from './commandTypes';
import type {QueueSelection} from './types';
import type {Provider} from '../../catalog-ui/services/providers';
import type {TrackFields} from '../../catalog-ui/services/track';

export let commands = createEmitter<PlaybackEvents>();

export function bindPlaybackCommands(events: typeof commands) {
  const previous = commands;
  commands = events;
  return () => {
    commands = previous;
  };
}

export function subscribePlaybackEvent<K extends keyof PlaybackEvents>(
  name: K,
  listener: (payload: PlaybackEvents[K]) => void,
) {
  return commands.addListener(name, listener);
}

export type PlayTracks = Omit<QueueSelection, 'data' | 'api'> & {
  tracks: readonly TrackFields[];
  api?: Provider;
  shuffle?: boolean;
  contextTitle?: string;
};

async function run(task: (ctx: Context) => void | Promise<void>) {
  let ctx: Context | undefined;
  try {
    ctx = getContext();
    await task(ctx);
  } catch (error) {
    ctx?.get('rewindUi')?.reportError(error);
  }
}

export function playTracks({
  song,
  tracks,
  index,
  api = 'netEase',
  shuffle,
  contextTitle,
  ...options
}: PlayTracks) {
  commands.emit('Player', {song, data: tracks, index, api, ...options});
  return run(async (ctx) => {
    const queue = ctx.get('queue');
    const playback = ctx.get('playback');
    if (!queue || !playback) throw new Error('播放服务未启用');
    if (!tracks[index]) throw new Error('播放指令缺少有效队列位置');
    const entryId = (song as RewindTrack).queueEntryId;
    if (entryId && queue.snapshot().entries.some((entry) => entry.entryId === entryId))
      queue.select(entryId);
    else if (options.type === 'insert') {
      queue.insertNext([toTrack(song, api)]);
      queue.next();
    } else
      queue.replace(
        tracks.map((track) => toTrack(track, api)),
        index,
        {shuffle, contextTitle},
      );
    if (options.restore) await playback.prepare(ctx.get('history')?.checkpoint()?.positionMs ?? 0);
    else await playback.play();
  });
}

export function insertTracks({
  tracks,
  api = 'netEase',
  onInserted,
}: {
  tracks: readonly TrackFields[];
  api?: Provider;
  onInserted?(): void;
}) {
  return run((ctx) =>
    insertQueueTracks(
      ctx,
      tracks.map((track) => toTrack(track, api)),
      onInserted,
    ),
  );
}

export async function insertQueueTracks(
  ctx: Context,
  tracks: readonly Track[],
  onInserted?: () => void,
) {
  if (!tracks.length) return;
  const queue = ctx.get('queue');
  const playback = ctx.get('playback');
  if (!queue || !playback) throw new Error('播放服务未启用');
  const empty = queue.snapshot().entries.length === 0;
  queue.insertNext(tracks);
  onInserted?.();
  commands.emit('QueueInserted', tracks[0].title);
  if (empty) await playback.play();
}

export function clearQueue() {
  commands.emit('Player', {type: 'clearPlayingList'});
  return run((ctx) => {
    const queue = ctx.get('queue');
    if (!queue) throw new Error('播放队列未启用');
    queue.clear();
  });
}

export function removeFromPlaybackQueue(selection: {item: TrackFields; api?: Provider}) {
  return run((ctx) => {
    const queue = ctx.get('queue');
    if (!queue) throw new Error('播放队列未启用');
    const song = selection.item as RewindTrack;
    const ref = toTrack(song, selection.api).ref;
    const entry = queue
      .snapshot()
      .entries.find(({entryId, track}) =>
        song.queueEntryId
          ? entryId === song.queueEntryId
          : track.ref.sourceId === ref.sourceId && track.ref.trackId === ref.trackId,
      );
    if (entry) queue.remove(entry.entryId);
  });
}

export function moveUpcoming(entryId: string, target: 'earlier' | 'later' | {toEntryId: string}) {
  return run((ctx) => {
    const queue = ctx.get('queue');
    if (!queue) throw new Error('播放队列未启用');
    queue.moveUpcoming(entryId, target);
  });
}

export function pausePlayback() {
  return run(async (ctx) => {
    const playback = ctx.get('playback');
    if (!playback) throw new Error('播放服务未启用');
    await playback.pause();
  });
}

export function closePlayer() {
  commands.emit('PlayerClose');
}

export function schedulePlaybackStop(minutes: number) {
  commands.emit('CloseTimerEvent', minutes);
}

export function setPlayerHidden({hide}: PlaybackEvents['HidePlayer']) {
  commands.emit('HidePlayer', {hide});
}

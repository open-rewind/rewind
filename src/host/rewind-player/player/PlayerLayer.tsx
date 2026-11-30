import {useCallback, useEffect, useState, useSyncExternalStore} from 'react';
import type {Context} from '@openrewind/core';
import {z} from 'zod';
import Player from './index';
import type {Settings} from '../../shared/rewind-ui/settings/defaults';
import type {LyricRow} from '../../shared/rewind-ui/utils/parseLyric';
import {getPlayerQueue} from '../../shared/catalog-ui/services/cordisTracks';
import NowPlayingModal from '../modals/NowPlayingModal';
import ChangePlaylistModal from '../modals/ChangePlaylistModal';
import {toast} from '../../shared/rewind-ui/native/toast';
import {errorMessage} from '../../shared/rewind-ui/utils/types';

const parameters = z.object({
  settings: z.custom<Settings>((value) => !!value && typeof value === 'object'),
  bottomPaddingValue: z.number(),
  showMiniPlayer: z.boolean().default(true),
  light: z.boolean().default(false),
});

export default function PlayerLayer({ctx, params}: {ctx: Context; params?: unknown}) {
  const {settings, bottomPaddingValue, showMiniPlayer, light} = parameters.parse(params);
  const queue = useSyncExternalStore(
    useCallback(
      (listener) => {
        const dispose = ctx.queue.subscribe(listener);
        return () => {
          void dispose();
        };
      },
      [ctx],
    ),
    useCallback(() => ctx.queue.snapshot(), [ctx]),
  );
  const projection = getPlayerQueue(ctx);
  const [displayNowPlaying, setDisplayNowPlaying] = useState(false);
  const [lyrics, setLyrics] = useState<{lyric: LyricRow[] | null; hasTrans: boolean}>({
    lyric: null,
    hasTrans: false,
  });
  useEffect(() => {
    if (!queue.currentId) setDisplayNowPlaying(false);
  }, [queue.currentId]);
  useEffect(() => {
    if (!settings.autoLoadLastPlayedTracks) return;
    let active = true;
    const restore = () => {
      const history = ctx.get('history');
      if (!active || !history || ctx.queue.snapshot().entries.length) return;
      void history.restore().catch((error) => {
        if (active) toast('恢复播放队列失败：' + errorMessage(error));
      });
    };
    const stopWatching = ctx.on('internal/service', (name) => {
      if (name === 'history') restore();
    });
    restore();
    return () => {
      active = false;
      stopWatching();
    };
  }, [ctx, settings.autoLoadLastPlayedTracks]);
  return (
    <>
      <Player
        ctx={ctx}
        {...projection}
        {...lyrics}
        settings={settings}
        bottomPaddingValue={bottomPaddingValue}
        showMiniPlayer={showMiniPlayer}
        light={light}
        setLyric={(lyric, hasTrans) => setLyrics({lyric, hasTrans})}
        setDisplayNowPlaying={setDisplayNowPlaying}
      />
      {projection.api !== null && projection.playingIndex !== null && (
        <NowPlayingModal
          key={String(light)}
          api={projection.api}
          data={projection.tracks}
          songItem={projection.songItem}
          index={projection.playingIndex}
          setDisplayNowPlaying={setDisplayNowPlaying}
          show={displayNowPlaying}
          order={queue.order}
          playMode={queue.mode}
        />
      )}
      <ChangePlaylistModal songItem={projection.songItem} />
    </>
  );
}

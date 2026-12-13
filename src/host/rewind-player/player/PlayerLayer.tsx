import {useCallback, useEffect, useRef, useState, useSyncExternalStore} from 'react';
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
import {closePlayer} from '../../shared/rewind-ui/player/commands';
import {upcomingEntries} from '../../queue';

const parameters = z.object({
  settings: z.custom<Settings>((value) => !!value && typeof value === 'object'),
  bottomInset: z.number().default(0),
  onMiniHeightChange: z
    .custom<(height: number) => void>((value) => typeof value === 'function')
    .optional(),
  onExpandedChange: z
    .custom<(expanded: boolean) => void>((value) => typeof value === 'function')
    .optional(),
  showMiniPlayer: z.boolean().default(true),
  light: z.boolean().default(false),
});

export default function PlayerLayer({
  ctx,
  params,
  playerRef,
}: {
  ctx: Context;
  params?: unknown;
  playerRef?: React.Ref<Player>;
}) {
  const layout = parameters.parse(params);
  const {settings} = layout;
  const queueView = useRef<NowPlayingModal>(null);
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
  const upcoming = upcomingEntries(queue);
  const [displayNowPlaying, setDisplayNowPlaying] = useState(false);
  const [lyrics, setLyrics] = useState<{
    lyric: LyricRow[] | null;
    hasTrans: boolean;
    lyricSourceId?: string;
  }>({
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
        ref={playerRef}
        ctx={ctx}
        {...projection}
        {...lyrics}
        {...layout}
        displayNowPlaying={displayNowPlaying}
        onQueueBack={() => queueView.current?.onClose()}
        queueView={
          displayNowPlaying &&
          projection.api !== null &&
          projection.playingIndex !== null && (
            <NowPlayingModal
              ref={queueView}
              api={projection.api}
              data={projection.tracks}
              songItem={projection.songItem}
              index={projection.playingIndex}
              setDisplayNowPlaying={setDisplayNowPlaying}
              show={displayNowPlaying}
              order={queue.order}
              shuffle={queue.shuffle}
              repeat={queue.repeat}
              priority={upcoming.upNext}
              contextOrder={upcoming.context}
              contextTitle={queue.contextTitle}
              chooseMusic={() => {
                closePlayer();
                ctx.rewindUi.navigate('SearchPage');
              }}
              onClearUpcoming={() => ctx.queue.clearUpcoming()}
              getSourceName={(sourceId) => ctx.sources.get(sourceId)?.name}
              onSetShuffle={(enabled) => ctx.queue.setShuffle(enabled)}
              onSetRepeat={(repeat) => ctx.queue.setRepeat(repeat)}
              history={ctx.get('history')}
              playHistory={(track) => {
                ctx.queue.insertNext([track]);
                void ctx.playback
                  .next()
                  .catch((error) => toast('播放失败：' + errorMessage(error)));
              }}
            />
          )
        }
        setLyric={(lyric, hasTrans, lyricSourceId) => setLyrics({lyric, hasTrans, lyricSourceId})}
        setDisplayNowPlaying={setDisplayNowPlaying}
      />
      <ChangePlaylistModal songItem={projection.songItem} />
    </>
  );
}

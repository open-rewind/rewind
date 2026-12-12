// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {createContext, useContext, useMemo, useSyncExternalStore} from 'react';
import {Alert} from 'react-native';
import type {Context} from '@openrewind/core';
import {toTrack} from '../../../catalog-ui/services/cordisTracks';
import type {Provider} from '../../../catalog-ui/services/providers';
import type {TrackFields} from '../../../catalog-ui/services/track';
import locales from '../../locales';

export const CatalogTrackContext = createContext<Context | null>(null);
export function useCatalogTrackContext() {
  const ctx = useContext(CatalogTrackContext);
  if (!ctx) throw new Error('目录页面缺少歌曲服务');
  return ctx;
}
export function useLibraryActions(ctx: Context, song: TrackFields, api: Provider) {
  const library = ctx.get('musicLibrary')!;
  const offline = ctx.get('offlineMusic')!;
  const track = useMemo(() => toTrack(song, api), [song, api]);
  const entry = useSyncExternalStore(library.subscribe, () => library.entry(track.ref));
  const playing = useSyncExternalStore(
    (notify) => ctx.playback.subscribe(notify),
    () => {
      const {entry: current, status} = ctx.playback.snapshot();
      return (
        status === 'playing' &&
        current?.track.ref.sourceId === track.ref.sourceId &&
        current.track.ref.trackId === track.ref.trackId
      );
    },
  );
  const pending = useSyncExternalStore(offline.subscribe, () => offline.pending(track.ref));
  const report = ctx.rewindUi.reportError;
  const canDownload = ctx.sources.get(track.ref.sourceId)?.trackActions?.includes('download');
  return {
    track,
    playing,
    removeAdded:
      entry?.addedAt !== undefined && !entry.liked
        ? () => void library.setAdded(track, false).catch(report)
        : undefined,
    downloadAction:
      entry?.offlineFile || canDownload
        ? {
            title: pending
              ? locales.CANCEL_DOWNLOAD
              : entry?.offlineFile
                ? locales.REMOVE_DOWNLOAD
                : locales.DOWNLOAD_TO_APP,
            icon: pending ? 'stop' : entry?.offlineFile ? 'delete-outline' : 'arrow-down',
            run: () => {
              if (pending) offline.cancel(track.ref);
              else if (entry?.offlineFile)
                Alert.alert(
                  '移除下载',
                  `将删除《${track.title}》在回听中的离线副本，保留收藏和歌单条目。`,
                  [
                    {text: '取消', style: 'cancel'},
                    {
                      text: '移除',
                      style: 'destructive',
                      onPress: () => void offline.remove(track).catch(report),
                    },
                  ],
                );
              else void offline.save(track).catch(report);
            },
          }
        : undefined,
  };
}

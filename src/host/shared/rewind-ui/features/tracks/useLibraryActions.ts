// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {createContext, useContext, useMemo, useSyncExternalStore} from 'react';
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
  const pending = useSyncExternalStore(offline.subscribe, () => offline.pending(track.ref));
  const added = entry?.addedAt !== undefined;
  const report = ctx.rewindUi.reportError;
  const canDownload = ctx.sources.get(track.ref.sourceId)?.trackActions?.includes('download');
  return {
    track,
    libraryAction: {
      title: added ? locales.REMOVE_FROM_LIBRARY : locales.ADD_TO_LIBRARY,
      icon: added ? 'playlist-remove' : 'playlist-plus',
      destructive: added,
      run: () => void library.setAdded(track, !added).catch(report),
    },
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
              else
                void (entry?.offlineFile ? offline.remove(track) : offline.save(track)).catch(
                  report,
                );
            },
          }
        : undefined,
  };
}

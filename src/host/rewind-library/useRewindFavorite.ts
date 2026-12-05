// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useRef, useState, useSyncExternalStore} from 'react';
import type {Context} from '@openrewind/core';
import type {Track} from '@openrewind/music';
import {useOptionalService} from '../shared/rewind-ui/useOptionalService';

const noEvents = () => () => {};

export function useRewindFavorite(ctx: Context, track: Track) {
  const library = useOptionalService(ctx, 'musicLibrary');
  const liked = useSyncExternalStore(
    library?.subscribe ?? noEvents,
    () => !!library?.entry(track.ref)?.liked,
  );
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  if (!library) return undefined;
  return {
    title: liked ? '取消回听收藏' : '收藏到回听',
    icon: liked ? 'heart' : 'heart-outline',
    liked,
    busy,
    async run() {
      if (pending.current) return;
      pending.current = true;
      setBusy(true);
      try {
        await library.setLiked(track, !liked);
      } catch (error) {
        ctx.rewindUi.reportError(error);
      } finally {
        pending.current = false;
        setBusy(false);
      }
    },
  };
}

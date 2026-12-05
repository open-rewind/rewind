// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {TrackFields} from '../shared/catalog-ui/services/track';
import type {Provider} from '../shared/catalog-ui/services/providers';
import ActionRow from '../shared/rewind-ui/modals/ActionRow';
import type {Context} from '@openrewind/core';
import {useLibraryActions} from '../shared/rewind-ui/features/tracks/useLibraryActions';
import locales from '../shared/rewind-ui/locales';
import FavoriteControl, {PlatformFavoriteControl} from './FavoriteControl';
import {closePlayer} from '../shared/rewind-ui/player/commands';

export default function LibraryTrackActions({
  ctx,
  song,
  api,
  onClose,
}: {
  ctx: Context;
  song: TrackFields;
  api: Provider;
  onClose?(): void;
}) {
  const {track, removeAdded, downloadAction} = useLibraryActions(ctx, song, api);
  return (
    <>
      <ActionRow
        title={locales.APPEND_QUEUE}
        icon="format-list-bulleted"
        onPress={() => {
          ctx.queue.append([track]);
          onClose?.();
        }}
      />
      {downloadAction && (
        <ActionRow
          icon={downloadAction.icon}
          title={downloadAction.title}
          onPress={downloadAction.run}
        />
      )}
      <FavoriteControl ctx={ctx} track={track} />
      <PlatformFavoriteControl
        ctx={ctx}
        track={track}
        onNavigate={() => {
          onClose?.();
          closePlayer();
        }}
      />
      {removeAdded && (
        <ActionRow
          title={locales.REMOVE_FROM_LIBRARY}
          icon="playlist-remove"
          onPress={removeAdded}
        />
      )}
    </>
  );
}

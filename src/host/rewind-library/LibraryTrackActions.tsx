// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useMemo, useSyncExternalStore} from 'react';
import type {TrackFields} from '../shared/catalog-ui/services/track';
import type {Provider} from '../shared/catalog-ui/services/providers';
import {toTrack} from '../shared/catalog-ui/services/cordisTracks';
import ActionRow from '../shared/rewind-ui/modals/ActionRow';
import {getContext} from '../shared/rewind-ui/runtime';

export default function LibraryTrackActions({
  song,
  api,
  onClose,
}: {
  song: TrackFields;
  api: Provider;
  onClose?(): void;
}) {
  const ctx = getContext();
  const library = ctx.musicLibrary;
  const offline = ctx.offlineMusic;
  const track = useMemo(() => toTrack(song, api), [song, api]);
  const entry = useSyncExternalStore(library.subscribe, () => library.entry(track.ref));
  const pending = useSyncExternalStore(offline.subscribe, () => offline.pending(track.ref));
  const added = entry?.addedAt !== undefined;
  const report = ctx.rewindUi.reportError;
  const canDownload = ctx.sources.get(track.ref.sourceId)?.trackActions?.includes('download');
  return (
    <>
      <ActionRow
        title={added ? '从资料库移除' : '加入资料库'}
        onPress={() => void library.setAdded(track, !added).catch(report)}
      />
      <ActionRow
        title="添加到队列末尾"
        onPress={() => {
          ctx.queue.append([track]);
          onClose?.();
        }}
      />
      {(entry?.offlineFile || canDownload) && (
        <ActionRow
          title={pending ? '取消下载' : entry?.offlineFile ? '移除下载' : '下载到应用'}
          onPress={() => {
            if (pending) offline.cancel(track.ref);
            else
              void (entry?.offlineFile ? offline.remove(track) : offline.save(track)).catch(report);
          }}
        />
      )}
    </>
  );
}

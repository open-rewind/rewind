// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useMemo, useSyncExternalStore} from 'react';
import type {Context} from '@openrewind/core';
import type {Track} from '@openrewind/music';
import {Pressable, StyleSheet, Text} from 'react-native';
import Icon from '../../rewind-ui/components/Icon';
import {useCatalogTrackContext} from '../../rewind-ui/features/tracks/useLibraryActions';
import {useDisplayColors} from '../../rewind-ui/theme/useDisplayColors';
import {toTrack} from '../services/cordisTracks';
import type {TrackFields} from '../services/track';
import locales from '../../rewind-ui/locales';

export default function AlbumDownload({
  items,
  sourceId,
  id,
}: {
  items: TrackFields[];
  sourceId: string;
  id: string;
}) {
  const ctx = useCatalogTrackContext();
  const tracks = useMemo(() => items.map((song) => toTrack(song)), [items]);
  return <CollectionDownload ctx={ctx} tracks={tracks} sourceId={sourceId} collectionId={id} />;
}

export function CollectionDownload({
  ctx,
  tracks,
  sourceId,
  collectionId,
  downloadLabel = locales.DOWNLOAD_ALBUM,
}: {
  ctx: Context;
  tracks: readonly Track[];
  sourceId: string;
  collectionId: string;
  downloadLabel?: string;
}) {
  const colors = useDisplayColors();
  const offline = ctx.offlineMusic;
  const key = JSON.stringify([sourceId, collectionId]);
  const running = useSyncExternalStore(offline.subscribe, () => offline.albumPending(key));
  const count = useSyncExternalStore(ctx.musicLibrary.subscribe, () =>
    tracks.reduce((total, {ref}) => total + Number(Boolean(offline.uri(ref))), 0),
  );
  if (
    !tracks.length ||
    !tracks.every(({ref}) => ctx.sources.get(ref.sourceId)?.trackActions?.includes('download'))
  )
    return null;
  const complete = count === tracks.length;
  const label = running
    ? locales.CANCEL_DOWNLOAD
    : complete
      ? locales.LIBRARY_DOWNLOADS
      : downloadLabel;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityValue={running ? {min: 0, max: tracks.length, now: count} : undefined}
      disabled={complete && !running}
      accessibilityState={{disabled: complete && !running, busy: running}}
      hitSlop={4}
      onPress={() => {
        if (running) offline.cancelAlbum(key);
        else void offline.saveAlbum(key, tracks).catch(ctx.rewindUi.reportError);
      }}
      style={({pressed}) => [
        styles.button,
        {backgroundColor: colors.bar},
        pressed && {opacity: 0.7},
      ]}
    >
      <Icon
        name={running ? 'stop' : complete ? 'check' : 'arrow-down'}
        size={21}
        color={colors.text}
      />
      {running && (
        <Text style={[styles.progress, {color: colors.secondaryText}]}>
          {count}/{tracks.length}
        </Text>
      )}
    </Pressable>
  );
}
const styles = StyleSheet.create({
  button: {
    minHeight: 40,
    minWidth: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  progress: {fontSize: 10},
});

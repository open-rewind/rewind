// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useMemo, useSyncExternalStore} from 'react';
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
  const colors = useDisplayColors();
  const ctx = useCatalogTrackContext();
  const offline = ctx.offlineMusic;
  const key = JSON.stringify([sourceId, id]);
  const tracks = useMemo(() => items.map((song) => toTrack(song)), [items]);
  const running = useSyncExternalStore(offline.subscribe, () => offline.albumPending(key));
  const count = useSyncExternalStore(ctx.musicLibrary.subscribe, () =>
    tracks.reduce((total, {ref}) => total + Number(Boolean(offline.uri(ref))), 0),
  );
  if (!ctx.sources.get(sourceId)?.trackActions?.includes('download')) return null;
  const complete = count === tracks.length;
  const label = running
    ? locales.CANCEL_DOWNLOAD
    : complete
      ? locales.LIBRARY_DOWNLOADS
      : locales.DOWNLOAD_ALBUM;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityValue={running ? {min: 0, max: tracks.length, now: count} : undefined}
      disabled={complete && !running}
      accessibilityState={{disabled: complete && !running, busy: running}}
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
    minHeight: 48,
    minWidth: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  progress: {fontSize: 10},
});

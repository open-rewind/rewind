// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {jest} from '@jest/globals';
import renderer, {act} from 'react-test-renderer';
import {MusicLibrary} from '../../../music-library';
import type {Track, TrackRef} from '@openrewind/music';

Object.assign(globalThis, {IS_REACT_ACT_ENVIRONMENT: true});
const tracks = ['1', '2'].map((id) => ({
  ref: {sourceId: 'net', trackId: id},
  title: id,
  artists: [],
}));
const library = new MusicLibrary([], async () => {});
const listeners = new Set<() => void>();
let supported = true;
let running = false;
const saveAlbum = jest.fn(async (_id: string, _tracks: readonly Track[]) => {
  running = true;
  for (const notify of listeners) notify();
});
const cancelAlbum = jest.fn(() => {
  running = false;
  for (const notify of listeners) notify();
});
jest.unstable_mockModule('react-native', () => ({
  useColorScheme: () => 'light',
  Pressable: 'Pressable',
  Text: 'Text',
  StyleSheet: {create: (styles: object) => styles},
}));
jest.unstable_mockModule('../../rewind-ui/components/Icon', () => ({default: 'Icon'}));
jest.unstable_mockModule('../../rewind-ui/theme/constants', () => ({palette: {}}));
jest.unstable_mockModule('../../rewind-ui/locales', () => ({
  default: {
    CANCEL_DOWNLOAD: '取消下载',
    DOWNLOAD_ALBUM: '下载整张专辑',
    LIBRARY_DOWNLOADS: '已下载',
  },
}));
jest.unstable_mockModule('../services/cordisTracks', () => ({
  sourceIds: {netEase: 'net'},
  toTrack: ({id}: {id: string}) => tracks.find(({ref}) => ref.trackId === id),
}));
jest.unstable_mockModule('../../rewind-ui/features/tracks/useLibraryActions', () => ({
  useCatalogTrackContext: () => ({
    sources: {get: () => ({trackActions: supported ? ['download'] : []})},
    musicLibrary: library,
    rewindUi: {reportError() {}},
    offlineMusic: {
      albumPending: () => running,
      subscribe(listener: () => void) {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      },
      uri: (ref: TrackRef) => library.entry(ref)?.offlineFile,
      saveAlbum,
      cancelAlbum,
    },
  }),
}));
const {default: AlbumDownload} = await import('./AlbumDownload');

test('专辑下载按钮按音源能力、进度与离线索引展示状态', async () => {
  const element = () => <AlbumDownload sourceId="net" id="8" items={[{id: '1'}, {id: '2'}]} />;
  let tree!: renderer.ReactTestRenderer;
  supported = false;
  await act(async () => {
    tree = renderer.create(element());
  });
  try {
    expect(tree.toJSON()).toBeNull();
    supported = true;
    await act(async () => tree.update(element()));
    const button = () => tree.root.findByProps({accessibilityRole: 'button'});
    expect(button().props.accessibilityLabel).toBe('下载整张专辑');
    await act(async () => {
      button().props.onPress();
    });
    expect(saveAlbum).toHaveBeenCalledWith(JSON.stringify(['net', '8']), tracks);
    expect(button().props.accessibilityLabel).toBe('取消下载');
    await act(async () => library.setOfflineFile(tracks[0], 'file-one'));
    expect(button().props.accessibilityValue.now).toBe(1);
    await act(async () => {
      button().props.onPress();
    });
    expect(cancelAlbum).toHaveBeenCalled();
    await act(async () => library.setOfflineFile(tracks[1], 'file-two'));
    expect(button().props.accessibilityLabel).toBe('已下载');
    expect(button().props.accessibilityState.disabled).toBe(true);
  } finally {
    await act(async () => tree.unmount());
  }
});

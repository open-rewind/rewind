// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {jest} from '@jest/globals';
import {createContext, useContext} from 'react';
import {Context} from '@openrewind/core';
import renderer, {act} from 'react-test-renderer';

Object.assign(globalThis, {IS_REACT_ACT_ENVIRONMENT: true});
const save = jest.fn(),
  favorite = jest.fn(async () => undefined);
const provided = createContext<Context | null>(null);
jest.unstable_mockModule('react-native', () => ({
  View: 'View',
  Text: 'Text',
  Pressable: 'Pressable',
  ScrollView: 'ScrollView',
  StyleSheet: {create: (styles: object) => styles},
  useWindowDimensions: () => ({width: 400, fontScale: 2}),
  useColorScheme: () => 'light',
}));
jest.unstable_mockModule('../../components/Icon', () => ({default: 'Icon'}));
jest.unstable_mockModule('./SongRow', () => ({default: 'SongRow'}));
jest.unstable_mockModule('../../theme/motion', () => ({ReducedMotionContext: createContext(true)}));
jest.unstable_mockModule('./useLibraryActions', () => ({
  CatalogTrackContext: provided,
  useCatalogTrackContext: () => useContext(provided),
  useLibraryActions: (_ctx: Context, {id}: {id: number}) => ({
    track: {ref: {sourceId: 'test', trackId: String(id)}},
    downloadAction: {title: id === 1 ? '移除下载' : '下载到应用', run: save},
  }),
}));
jest.unstable_mockModule('../../../../rewind-library/useFavorite', () => ({
  useFavorite: (_ctx: Context, track: {ref: {trackId: string}}) => ({
    title: track.ref.trackId === '1' ? '取消回听收藏' : '收藏到回听',
    run: favorite,
  }),
}));
const {default: SongRow} = await import('./SongRow');
const {SwipeTrackRow, withSwipeTrackList} = await import('./SwipeTrackRow');
test('左滑露出可访问操作，切换到另一行会收起前一行', async () => {
  const scrolls: ReturnType<typeof jest.fn>[] = [];
  const ctx = new Context();
  const snapshot = jest.fn(() => ({
    status: 'playing',
    entry: {track: {ref: {sourceId: 'test', trackId: '1'}}},
  }));
  const listeners = new Set<() => void>();
  ctx.provide('playback', {
    snapshot,
    subscribe: (notify: () => void) => {
      listeners.add(notify);
      return () => {
        listeners.delete(notify);
      };
    },
  });
  const List = withSwipeTrackList(ctx, () => (
    <>
      <SwipeTrackRow api="netEase" songItem={{id: 1}} />
      <SwipeTrackRow api="netEase" songItem={{id: 2}} />
    </>
  ));
  let tree!: renderer.ReactTestRenderer;
  await act(async () => {
    tree = renderer.create(<List />, {
      createNodeMock: ({type}) => {
        if (type !== 'ScrollView') return null;
        const scrollTo = jest.fn();
        scrolls.push(scrollTo);
        return {scrollTo};
      },
    });
  });
  try {
    const indicators = () => tree.root.findAllByType(SongRow).map((row) => row.props.playing);
    expect(indicators()).toEqual([true, false]);
    snapshot.mockReturnValue({...snapshot(), status: 'error'});
    await act(async () => {
      listeners.forEach((notify) => notify());
    });
    expect(indicators()).toEqual([false, false]);
    const [first, second] = tree.root.findAllByProps({horizontal: true});
    expect(first.props.snapToOffsets).toEqual([0, 376]);
    for (const title of ['取消回听收藏', '移除下载']) {
      const action = first.findByProps({accessibilityLabel: title});
      expect(action.findByProps({children: title}).children).toEqual([title]);
    }
    expect(
      tree.root.findAllByProps({importantForAccessibility: 'no-hide-descendants'}),
    ).toHaveLength(2);
    await act(async () => {
      first.props.onScrollBeginDrag();
      first.props.onScroll({nativeEvent: {contentOffset: {x: 128}}});
    });
    expect(tree.root.findAllByProps({importantForAccessibility: 'auto'})).toHaveLength(1);
    await act(async () => {
      second.props.onScrollBeginDrag();
    });
    expect(scrolls[0]).toHaveBeenCalledWith({x: 0, animated: false});
    await act(async () => {
      second.findByProps({accessibilityLabel: '下载到应用'}).props.onPress();
    });
    expect(save).toHaveBeenCalledTimes(1);
    expect(favorite).not.toHaveBeenCalled();
    expect(scrolls[1]).toHaveBeenCalledWith({x: 0, animated: false});
  } finally {
    await act(async () => tree.unmount());
  }
});

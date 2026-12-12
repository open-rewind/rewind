// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type RefObject,
} from 'react';
import {Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions} from 'react-native';
import Icon from '../../components/Icon';
import {ReducedMotionContext} from '../../theme/motion';
import {CatalogTrackContext, useCatalogTrackContext, useLibraryActions} from './useLibraryActions';
import type {Context} from '@openrewind/core';
import type {TrackFields} from '../../../catalog-ui/services/track';
import type {Provider} from '../../../catalog-ui/services/providers';
import SongRow from './SongRow';
import {useFavorite} from '../../../../rewind-library/useFavorite';
import {useDisplayColors} from '../../theme/useDisplayColors';

const OpenRow = createContext<RefObject<(() => void) | undefined> | null>(null);
export function withSwipeTrackList<P extends object>(ctx: Context, Page: React.ComponentType<P>) {
  return function SwipeTrackList(props: P) {
    const opened = useRef<() => void>(undefined);
    return (
      <CatalogTrackContext.Provider value={ctx}>
        <OpenRow.Provider value={opened}>
          <Page {...props} />
        </OpenRow.Provider>
      </CatalogTrackContext.Provider>
    );
  };
}

export function SwipeTrackRow({
  api,
  ...props
}: React.ComponentProps<typeof SongRow> & {songItem: TrackFields; api: Provider}) {
  const {width: screenWidth, fontScale} = useWindowDimensions();
  const list = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [width, setWidth] = useState(screenWidth);
  const [revealed, setRevealed] = useState(false);
  const opened = useContext(OpenRow);
  const reduced = useContext(ReducedMotionContext);
  const close = useCallback(() => list.current?.scrollTo({x: 0, animated: !reduced}), [reduced]);
  const ctx = useCatalogTrackContext();
  const {track, downloadAction} = useLibraryActions(ctx, props.songItem, api);
  const playing = useSyncExternalStore(
    (notify) => ctx.playback.subscribe(notify),
    () => {
      const {entry, status} = ctx.playback.snapshot();
      return (
        status === 'playing' &&
        entry?.track.ref.sourceId === track.ref.sourceId &&
        entry.track.ref.trackId === track.ref.trackId
      );
    },
  );
  const favorite = useFavorite(ctx, track);
  const colors = useDisplayColors();
  const actions = [favorite, downloadAction].filter((action) => action !== undefined);
  useEffect(
    () => () => {
      if (opened?.current === close) opened.current = undefined;
    },
    [opened, close],
  );
  if (!actions.length) return <SongRow playing={playing} {...props} />;
  const actionWidth = Math.min(Math.ceil(94 * Math.max(1, fontScale)), width / actions.length);
  return (
    <View onLayout={({nativeEvent}) => setWidth(nativeEvent.layout.width)}>
      <ScrollView
        ref={list}
        horizontal
        nestedScrollEnabled
        showsHorizontalScrollIndicator={false}
        overScrollMode="never"
        decelerationRate="fast"
        snapToOffsets={[0, actions.length * actionWidth]}
        onScrollBeginDrag={() => {
          if (!opened || opened.current === close) return;
          opened.current?.();
          opened.current = close;
        }}
        scrollEventThrottle={32}
        onScroll={({nativeEvent}) => setRevealed(nativeEvent.contentOffset.x > 4)}
      >
        <View style={{width}}>
          <SongRow playing={playing} {...props} />
          {revealed && (
            <Pressable accessible={false} onPress={close} style={StyleSheet.absoluteFill} />
          )}
        </View>
        <View
          style={styles.actions}
          importantForAccessibility={revealed ? 'auto' : 'no-hide-descendants'}
        >
          {actions.map((action) => (
            <Pressable
              key={action.title}
              accessibilityRole="button"
              accessibilityLabel={action.title}
              disabled={action === favorite && favorite.busy}
              onPress={() => {
                if (action === favorite)
                  void favorite.run().then((error) => {
                    if (error) ctx.rewindUi.reportError(new Error(error));
                  });
                else void action.run();
                close();
              }}
              style={({pressed}) => [
                styles.action,
                {width: actionWidth, backgroundColor: colors.accent},
                pressed && styles.pressed,
              ]}
            >
              <Icon name={action.icon} color={colors.onAccent} size={21} />
              <Text style={[styles.title, {color: colors.onAccent}]}>{action.title}</Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}
const styles = StyleSheet.create({
  actions: {flexDirection: 'row'},
  action: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    paddingVertical: 4,
    gap: 2,
  },
  title: {fontSize: 12, fontWeight: '600', color: '#fff', textAlign: 'center'},
  pressed: {opacity: 0.7},
});

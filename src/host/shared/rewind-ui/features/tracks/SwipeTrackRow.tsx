// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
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
  const {libraryAction, downloadAction} = useLibraryActions(ctx, props.songItem, api);
  const actions = [libraryAction, ...(downloadAction ? [downloadAction] : [])];
  const actionWidth = Math.min(Math.ceil(94 * Math.max(1, fontScale)), width / actions.length);
  useEffect(
    () => () => {
      if (opened?.current === close) opened.current = undefined;
    },
    [opened, close],
  );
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
          <SongRow {...props} />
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
              onPress={() => {
                action.run();
                close();
              }}
              style={({pressed}) => [
                styles.action,
                {width: actionWidth},
                action === libraryAction && libraryAction.destructive && styles.destructive,
                pressed && styles.pressed,
              ]}
            >
              <Icon name={action.icon} color="#fff" size={21} />
              <Text style={styles.title}>{action.title}</Text>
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
    backgroundColor: '#005dc7',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    paddingVertical: 4,
    gap: 2,
  },
  title: {fontSize: 12, fontWeight: '600', color: '#fff', textAlign: 'center'},
  destructive: {backgroundColor: '#bd2c35'},
  pressed: {opacity: 0.7},
});

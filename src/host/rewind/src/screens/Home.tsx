// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useContext, useEffect, useState, useSyncExternalStore} from 'react';
import {Keyboard, Pressable, StyleSheet, Text, View} from 'react-native';
import Animated, {useAnimatedStyle, useSharedValue, withSpring} from 'react-native-reanimated';
import {SafeAreaView} from 'react-native-safe-area-context';
import {PluginView} from '@openrewind/core';
import SearchPage from '../../../search/SearchPage';
import {getContext} from '../../../shared/rewind-ui/runtime';
import {Icon} from '../../../shared/rewind-ui/components';
import {useDisplayColors} from '../../../shared/rewind-ui/theme/useDisplayColors';
import locales from '../../../shared/rewind-ui/locales';
import DiscoveryFeed from './DiscoveryFeed';
import {useOptionalService} from '../../../shared/rewind-ui/useOptionalService';
import {sourceIds} from '../../../shared/catalog-ui/services/sourceIds';
import {dockInset, motion, radius} from '../../../shared/rewind-ui/theme/tokens';
import {ReducedMotionContext} from '../../../shared/rewind-ui/theme/motion';

export const tabs = [
  {id: 'home', title: locales.HOME_TAB, icon: 'home'},
  {id: 'library', title: locales.MUSIC_LIBRARY, icon: 'music-box-multiple'},
  {id: 'search', title: locales.SEARCH, icon: 'magnify'},
] as const;
export type HomeTab = (typeof tabs)[number]['id'];

function SourcesAction() {
  const ctx = getContext();
  const colors = useDisplayColors();
  const sources = useOptionalService(ctx, 'sources');
  const count = useSyncExternalStore(
    (notify) => sources?.subscribe(notify) ?? (() => {}),
    () => sources?.list().length ?? 0,
  );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        count ? `${locales.SOURCES_AND_PLUGINS}，已启用 ${count} 个` : locales.SOURCES_AND_PLUGINS
      }
      hitSlop={4}
      style={[styles.action, {backgroundColor: colors.bar}]}
      onPress={() => ctx.ui.navigate('plugins')}
    >
      <Icon name="layers-outline" size={20} />
      {count > 0 && (
        <View style={[styles.countDot, {backgroundColor: colors.accent}]}>
          <Text style={[styles.countLabel, {color: colors.onAccent}]}>{count}</Text>
        </View>
      )}
    </Pressable>
  );
}

const empty = [] as const;
function NewPlaylistAction({onPress}: {onPress(): void}) {
  const ctx = getContext();
  const colors = useDisplayColors();
  const sources = useOptionalService(ctx, 'sources');
  const accounts = useOptionalService(ctx, 'catalogAccounts');
  const local = useOptionalService(ctx, 'playlists');
  const memberships = useSyncExternalStore(
    (notify) => {
      const stop = accounts?.subscribe(notify);
      return () => {
        void stop?.();
      };
    },
    () => accounts?.list() ?? empty,
  );
  const available = useSyncExternalStore(
    (notify) => {
      const stops = [
        sources?.subscribe(notify),
        ...memberships.map((account) => account.subscribe(notify)),
      ];
      return () => {
        for (const stop of stops) void stop?.();
      };
    },
    () =>
      sources?.list().some((source) => {
        if (source.id === sourceIds.local) return !!local;
        const account = accounts?.get(source.id);
        return (
          !!source.playlists?.create &&
          (!account || account.snapshot().loginProfile?.userId != null)
        );
      }) ?? false,
  );
  if (!available) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={locales.NEW_PLAYLIST}
      onPress={onPress}
      style={[styles.action, {backgroundColor: colors.bar}]}
    >
      <Icon name="playlist-plus" size={22} />
    </Pressable>
  );
}

export function HomeTabBar({current, onChange}: {current: HomeTab; onChange(tab: HomeTab): void}) {
  const colors = useDisplayColors();
  const reduced = useContext(ReducedMotionContext);
  const currentIndex = tabs.findIndex(({id}) => id === current);
  const offset = useSharedValue(currentIndex);
  const [width, setWidth] = useState(0);
  const itemWidth = Math.max(0, width - 8) / tabs.length;
  useEffect(() => {
    offset.set(reduced ? currentIndex : withSpring(currentIndex, motion.POP));
  }, [currentIndex, offset, reduced]);
  const indicator = useAnimatedStyle(() => ({
    transform: [{translateX: offset.get() * itemWidth}],
  }));
  return (
    <View
      onLayout={({nativeEvent}) => setWidth(nativeEvent.layout.width)}
      style={[styles.tabs, {backgroundColor: colors.glass, borderColor: colors.hairline}]}
      accessibilityRole="tablist"
    >
      <Animated.View
        pointerEvents="none"
        style={[styles.indicator, {width: itemWidth, backgroundColor: colors.elevated}, indicator]}
      />
      {tabs.map(({id, title, icon}) => {
        const selected = current === id;
        return (
          <Pressable
            key={id}
            accessibilityRole="tab"
            accessibilityLabel={title}
            accessibilityState={{selected}}
            onPress={() => {
              Keyboard.dismiss();
              onChange(id);
            }}
            style={({pressed}) => [styles.tab, pressed && styles.pressed]}
          >
            <Icon name={icon} size={22} color={selected ? colors.accent : colors.secondaryText} />
            <Text
              numberOfLines={1}
              style={[styles.tabLabel, {color: selected ? colors.accent : colors.secondaryText}]}
            >
              {title}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function Home({tab}: {tab: HomeTab}) {
  const colors = useDisplayColors();
  const ctx = getContext();
  const [searchActive, setSearchActive] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [createRequest, setCreateRequest] = useState(0);
  useSyncExternalStore(
    (listener) => ctx.ui.subscribe(listener),
    () => ctx.ui.getRevision(),
  );
  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[styles.surface, {backgroundColor: colors.page}]}
    >
      {tab !== 'home' && !searchActive && (
        <View style={styles.heading}>
          <Text
            accessibilityRole="header"
            adjustsFontSizeToFit={tab === 'library'}
            numberOfLines={tab === 'library' ? 1 : undefined}
            style={[styles.title, {color: colors.text}]}
          >
            {tabs.find(({id}) => id === tab)?.title}
          </Text>
          {tab === 'library' && ctx.ui.pages().some(({id}) => id === 'LibraryPlaylists') && (
            <NewPlaylistAction onPress={() => setCreateRequest((count) => count + 1)} />
          )}
          {tab === 'library' && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={locales.SEARCH + ' · ' + locales.MUSIC_LIBRARY}
              accessibilityState={{expanded: filterOpen}}
              onPress={() => setFilterOpen((value) => !value)}
              style={[styles.action, {backgroundColor: filterOpen ? colors.elevated : colors.bar}]}
            >
              <Icon name="magnify" size={22} color={filterOpen ? colors.accent : colors.text} />
            </Pressable>
          )}
        </View>
      )}
      {tab === 'library' ? (
        ctx.ui
          .entries('rewind.home')
          .map((entry) => (
            <PluginView key={entry.id} entry={entry} params={{filterOpen, createRequest}} />
          ))
      ) : tab === 'search' ? (
        <SearchPage
          embedded
          onEditingChange={setSearchActive}
          navigation={{navigate: ctx.rewindUi.navigate, goBack: () => void ctx.ui.back()}}
          route={{key: 'search', name: 'SearchPage', params: undefined}}
        />
      ) : (
        <DiscoveryFeed
          ctx={ctx}
          actions={
            <>
              <SourcesAction />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={locales.SETTING}
                hitSlop={4}
                style={[styles.action, {backgroundColor: colors.bar}]}
                onPress={() => ctx.rewindUi.navigate('Settings')}
              >
                <Icon name="cog-outline" size={20} />
              </Pressable>
            </>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  surface: {flex: 1},
  heading: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  title: {flex: 1, fontSize: 32, fontWeight: '700'},
  action: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countDot: {
    position: 'absolute',
    top: 2,
    right: 2,
    minWidth: 16,
    height: 16,
    paddingHorizontal: 3,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countLabel: {fontSize: 10, fontWeight: '700', fontVariant: ['tabular-nums']},
  tabs: {
    flexDirection: 'row',
    marginHorizontal: dockInset,
    marginBottom: 4,
    padding: 4,
    minHeight: 60,
    borderRadius: radius.pill,
    borderWidth: 0.5,
    overflow: 'hidden',
  },
  indicator: {position: 'absolute', top: 4, bottom: 4, left: 4, borderRadius: radius.pill},
  tab: {
    flex: 1,
    minHeight: 50,
    paddingVertical: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 26,
  },
  tabLabel: {fontSize: 11, fontWeight: '600'},
  pressed: {opacity: 0.7},
});

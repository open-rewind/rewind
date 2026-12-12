// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useState, useSyncExternalStore} from 'react';
import {Keyboard, Pressable, StyleSheet, Text, View} from 'react-native';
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
export const tabs = [
  {id: 'home', title: locales.HOME_TAB, icon: 'home'},
  {id: 'library', title: locales.MUSIC_LIBRARY, icon: 'music-box-multiple'},
  {id: 'search', title: locales.SEARCH, icon: 'magnify'},
] as const;
export type HomeTab = (typeof tabs)[number]['id'];

const empty = [] as const;
function NewPlaylistAction({onPress}: {onPress(): void}) {
  const ctx = getContext();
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
      !!local ||
      (sources?.list().some((source) => {
        if (source.id === sourceIds.local) return !!local;
        const account = accounts?.get(source.id);
        return (
          !!source.playlists?.create &&
          (!account || account.snapshot().loginProfile?.userId != null)
        );
      }) ??
        false),
  );
  if (!available) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={locales.NEW_PLAYLIST}
      onPress={onPress}
      style={styles.action}
    >
      <Icon name="plus" size={28} />
    </Pressable>
  );
}

export function HomeTabBar({current, onChange}: {current: HomeTab; onChange(tab: HomeTab): void}) {
  const colors = useDisplayColors();
  return (
    <View style={[styles.tabs, {backgroundColor: colors.page}]} accessibilityRole="tablist">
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
            <Icon
              name={selected || icon === 'magnify' ? icon : icon + '-outline'}
              size={26}
              color={selected ? colors.accent : colors.secondaryText}
            />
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
              style={styles.action}
            >
              <Icon name="magnify" size={26} color={filterOpen ? colors.accent : colors.text} />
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
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="最近播放"
                onPress={() => ctx.rewindUi.navigate('MusicHistory')}
                style={styles.action}
              >
                <Icon name="history" size={26} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="音源与设置"
                style={styles.action}
                onPress={() => ctx.rewindUi.navigate('Settings')}
              >
                <Icon name="account-circle-outline" size={32} />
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
    width: 48,
    height: 48,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabs: {flexDirection: 'row', minHeight: 60, paddingHorizontal: 16, paddingBottom: 4},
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

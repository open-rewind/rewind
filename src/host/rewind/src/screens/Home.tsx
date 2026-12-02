// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useState, useSyncExternalStore} from 'react';
import {Keyboard, Pressable, StyleSheet, Text, View} from 'react-native';
import {Menu, MenuOption, MenuOptions, MenuTrigger} from 'react-native-popup-menu';
import {SafeAreaView} from 'react-native-safe-area-context';
import {PluginView} from '@openrewind/core';
import SearchPage from '../../../search/SearchPage';
import {getContext} from '../../../shared/rewind-ui/runtime';
import {Icon} from '../../../shared/rewind-ui/components';
import stopTimer from '../../../shared/rewind-ui/utils/stopTimer';
import {useDisplayColors} from '../../../shared/rewind-ui/theme/useDisplayColors';
import locales from '../../../shared/rewind-ui/locales';
import DiscoveryFeed from './DiscoveryFeed';

export const tabs = [
  {id: 'home', title: locales.HOME_TAB, icon: 'headphones'},
  {id: 'discover', title: locales.DISCOVER_TAB, icon: 'view-grid'},
  {id: 'radio', title: locales.RADIO_TAB, icon: 'radio-tower'},
  {id: 'library', title: locales.MUSIC_LIBRARY, icon: 'music-box-multiple'},
  {id: 'search', title: locales.SEARCH, icon: 'magnify'},
] as const;
export type HomeTab = (typeof tabs)[number]['id'];

export function HomeTabBar({current, onChange}: {current: HomeTab; onChange(tab: HomeTab): void}) {
  const colors = useDisplayColors();
  return (
    <View style={[styles.tabs, {backgroundColor: colors.bar}]} accessibilityRole="tablist">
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
            style={({pressed}) => [
              styles.tab,
              selected && {backgroundColor: colors.elevated},
              pressed && styles.pressed,
            ]}
          >
            <Icon name={icon} size={22} color={selected ? colors.accent : colors.text} />
            <Text
              numberOfLines={1}
              style={[styles.tabLabel, {color: selected ? colors.accent : colors.text}]}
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
  useSyncExternalStore(
    (listener) => ctx.ui.subscribe(listener),
    () => ctx.ui.getRevision(),
  );
  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[styles.surface, {backgroundColor: colors.page}]}
    >
      {!searchActive && (
        <View style={styles.heading}>
          <Text accessibilityRole="header" style={[styles.title, {color: colors.text}]}>
            {tabs.find(({id}) => id === tab)?.title}
          </Text>
          {tab === 'library' &&
            ctx.get('playlists') &&
            ctx.ui.pages().some(({id}) => id === 'LibraryPlaylists') && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={locales.NEW_PLAYLIST}
                onPress={() => ctx.rewindUi.navigate('LibraryPlaylists', {create: true})}
                style={[styles.action, {backgroundColor: colors.bar}]}
              >
                <Icon name="playlist-plus" size={22} />
              </Pressable>
            )}
          <Menu>
            <MenuTrigger
              accessibilityRole="button"
              accessibilityLabel={locales.MORE_ACTIONS}
              customStyles={{triggerWrapper: [styles.action, {backgroundColor: colors.bar}]}}
            >
              <Icon name="dots-vertical" size={21} />
            </MenuTrigger>
            <MenuOptions
              customStyles={{optionsContainer: [styles.menu, {backgroundColor: colors.elevated}]}}
            >
              <MenuOption onSelect={() => stopTimer.open()}>
                <Text style={[styles.option, {color: colors.text}]}>{locales.SLEEP_TIMER}</Text>
              </MenuOption>
              <MenuOption onSelect={() => ctx.rewindUi.navigate('MusicAccounts')}>
                <Text style={[styles.option, {color: colors.text}]}>{locales.MANAGE_ACCOUNTS}</Text>
              </MenuOption>
              <MenuOption onSelect={() => ctx.rewindUi.navigate('Settings')}>
                <Text style={[styles.option, {color: colors.text}]}>{locales.SETTING}</Text>
              </MenuOption>
            </MenuOptions>
          </Menu>
        </View>
      )}
      {tab === 'library' ? (
        ctx.ui.entries('rewind.home').map((entry) => <PluginView key={entry.id} entry={entry} />)
      ) : tab === 'search' ? (
        <SearchPage
          embedded
          onEditingChange={setSearchActive}
          navigation={{navigate: ctx.rewindUi.navigate, goBack: () => void ctx.ui.back()}}
          route={{key: 'search', name: 'SearchPage', params: undefined}}
        />
      ) : (
        <DiscoveryFeed ctx={ctx} tab={tab} />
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
    minWidth: 44,
    minHeight: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  option: {padding: 12, fontSize: 16},
  menu: {padding: 4, borderRadius: 14},
  tabs: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginBottom: 4,
    paddingHorizontal: 3,
    paddingVertical: 3,
    borderRadius: 32,
  },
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

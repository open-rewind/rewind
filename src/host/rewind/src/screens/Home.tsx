// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import React, {useSyncExternalStore} from 'react';
import {Keyboard, Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {PluginView, type PageEntry} from '@openrewind/core';
import SearchPage from '../../../search/SearchPage';
import {getContext} from '../../../shared/rewind-ui/runtime';
import {Icon} from '../../../shared/rewind-ui/components';
import stopTimer from '../../../shared/rewind-ui/utils/stopTimer';
import {palette} from '../../../shared/rewind-ui/theme/constants';
import locales from '../../../shared/rewind-ui/locales';

const tabs = [
  {id: 'library', title: locales.MUSIC_LIBRARY, icon: 'album'},
  {id: 'search', title: locales.SEARCH, icon: 'magnify'},
  {id: 'sources', title: locales.SOURCES, icon: 'music-circle-outline'},
] as const;
export type HomeTab = (typeof tabs)[number]['id'];

export function HomeTabBar({current, onChange}: {current: HomeTab; onChange(tab: HomeTab): void}) {
  return (
    <View style={styles.tabArea}>
      <View style={styles.tabs}>
        {tabs.map(({id, title, icon}) => (
          <Pressable
            key={id}
            accessibilityRole="tab"
            accessibilityLabel={title}
            accessibilityState={{selected: current === id}}
            onPress={() => {
              Keyboard.dismiss();
              onChange(id);
            }}
            style={({pressed}) => [
              styles.tab,
              current === id && styles.selected,
              pressed && styles.pressed,
            ]}
          >
            <Icon
              name={icon}
              size={21}
              color={current === id ? palette.accent : palette.secondaryText}
            />
            <Text style={[styles.tabLabel, current === id && styles.activeLabel]}>{title}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function SourceLinks() {
  const ctx = getContext();
  const sources = ctx.ui.pages('source');
  const extensions = ctx.ui.pages('extension');
  const providers = useSyncExternalStore(
    (listener) => {
      const stop = ctx.sources.subscribe(listener);
      return () => {
        void stop();
      };
    },
    () => ctx.sources.list(),
  );
  const withPage = new Set(sources.map(({ctx: owner}) => owner.pluginId));
  const withoutPage = providers.filter(({id}) => !withPage.has(id));
  const rows = (pages: readonly PageEntry[]) =>
    pages.map(({id, title}) => (
      <Pressable
        key={id}
        accessibilityRole="button"
        onPress={() => ctx.ui.navigate(id)}
        style={({pressed}) => [styles.sourceRow, pressed && styles.pressed]}
      >
        <Text style={styles.sourceTitle}>{title}</Text>
        <Text style={styles.arrow} importantForAccessibility="no">
          ›
        </Text>
      </Pressable>
    ));
  return (
    <ScrollView contentContainerStyle={styles.sources}>
      {rows(sources)}
      {withoutPage.map(({id, name}) => (
        <View key={id} style={styles.sourceRow}>
          <Text style={styles.sourceTitle}>{name}</Text>
        </View>
      ))}
      {providers.length === 0 && <Text style={styles.secondary}>{locales.NO_SOURCES}</Text>}
      {extensions.length > 0 && (
        <View style={styles.section}>
          <Text accessibilityRole="header" style={styles.secondary}>
            {locales.COMMUNITY_EXTENSIONS}
          </Text>
          {rows(extensions)}
        </View>
      )}
      <View style={styles.section}>
        <Pressable
          accessibilityRole="button"
          style={styles.sourceRow}
          onPress={() => ctx.ui.navigate('plugins')}
        >
          <Text style={styles.sourceTitle}>{locales.MANAGE_PLUGINS}</Text>
          <Text style={styles.arrow} importantForAccessibility="no">
            ›
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          style={styles.sourceRow}
          onPress={() => stopTimer.open()}
        >
          <Text style={styles.sourceTitle}>{locales.SLEEP_TIMER}</Text>
          <Text style={styles.arrow} importantForAccessibility="no">
            ›
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          style={styles.sourceRow}
          onPress={() => ctx.rewindUi.navigate('Settings')}
        >
          <Text style={styles.sourceTitle}>{locales.SETTING}</Text>
          <Text style={styles.arrow} importantForAccessibility="no">
            ›
          </Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

export default function Home({tab}: {tab: HomeTab}) {
  const ctx = getContext();
  useSyncExternalStore(
    (listener) => ctx.ui.subscribe(listener),
    () => ctx.ui.getRevision(),
  );
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.surface}>
      <View style={styles.heading}>
        <Text accessibilityRole="header" style={styles.title}>
          {tabs.find(({id}) => id === tab)?.title}
        </Text>
      </View>
      <View style={tab === 'library' ? styles.area : styles.hidden}>
        {ctx.ui.entries('rewind.home').map((entry) => (
          <PluginView key={entry.id} entry={entry} />
        ))}
      </View>
      <View style={tab === 'search' ? styles.area : styles.hidden}>
        <SearchPage
          embedded
          navigation={{navigate: ctx.rewindUi.navigate, goBack: () => void ctx.ui.back()}}
          route={{key: 'search', name: 'SearchPage', params: undefined}}
        />
      </View>
      {tab === 'sources' && <SourceLinks />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  surface: {flex: 1, backgroundColor: palette.background},
  heading: {paddingHorizontal: 20, paddingTop: 12, paddingBottom: 10},
  title: {fontSize: 30, color: palette.text, fontWeight: '700'},
  area: {flex: 1},
  hidden: {display: 'none'},
  sources: {paddingHorizontal: 20, paddingBottom: 16},
  sourceRow: {
    minHeight: 52,
    paddingVertical: 10,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: palette.border,
  },
  sourceTitle: {flex: 1, fontSize: 16, color: palette.text},
  arrow: {fontSize: 22, color: palette.secondaryText, marginRight: 4},
  section: {marginTop: 20},
  secondary: {color: palette.secondaryText, paddingVertical: 8},
  tabArea: {
    marginHorizontal: 12,
    marginBottom: 4,
    borderRadius: 16,
    backgroundColor: palette.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
  },
  tabs: {flexDirection: 'row', padding: 4, gap: 4},
  tab: {
    flex: 1,
    minHeight: 52,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
    gap: 3,
  },
  tabLabel: {color: palette.secondaryText, fontSize: 12},
  activeLabel: {color: palette.accent, fontWeight: '700'},
  selected: {backgroundColor: palette.background},
  pressed: {opacity: 0.75},
});

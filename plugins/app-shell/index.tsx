// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useCallback, useEffect, useSyncExternalStore} from 'react';
import {BackHandler, Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';
import {PluginView, type Context, type PluginManifest} from '@openrewind/core';

export const manifest = {
  id: 'org.openrewind.app-shell',
  name: '应用布局',
  version: '1.0.0',
  apiVersion: 1,
} satisfies PluginManifest;
export const name = 'app-shell';
export const inject = ['ui'];

function AppShell({ctx}: {ctx: Context}) {
  useSyncExternalStore(
    useCallback((listener) => ctx.ui.subscribe(listener), [ctx]),
    useCallback(() => ctx.ui.getRevision(), [ctx]),
  );
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => ctx.ui.back());
    return () => subscription.remove();
  }, [ctx]);
  const pages = ctx.ui.pages();
  const selected = pages.find((page) => page.id === ctx.ui.currentPage) ?? pages[0];
  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Text style={styles.brand}>回听</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.tabs}>
            {pages.map((page) => (
              <Pressable
                key={page.id}
                accessibilityRole="tab"
                accessibilityState={{selected: page === selected}}
                onPress={() => ctx.ui.navigate(page.id)}
                style={[styles.tab, page === selected && styles.selectedTab]}
              >
                <Text style={[styles.tabText, page === selected && styles.selectedText]}>
                  {page.title}
                </Text>
              </Pressable>
            ))}
          </View>
        </ScrollView>
      </View>
      <View style={styles.content}>
        {selected && <PluginView key={selected.id} entry={selected} />}
      </View>
      {ctx.ui.entries('shell.bottom').map((entry) => (
        <PluginView key={entry.id} entry={entry} />
      ))}
    </View>
  );
}

export function apply(ctx: Context) {
  ctx.ui.declareSlot('shell.bottom');
  ctx.ui.registerRoot(AppShell);
}

const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: '#f7f7f9'},
  header: {
    paddingTop: 18,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e7e7ec',
  },
  brand: {
    paddingHorizontal: 20,
    marginBottom: 14,
    color: '#202026',
    fontSize: 23,
    fontWeight: '700',
  },
  tabs: {flexDirection: 'row', paddingHorizontal: 12, gap: 8},
  tab: {
    minHeight: 46,
    paddingHorizontal: 12,
    justifyContent: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  selectedTab: {borderBottomColor: '#6652ce'},
  tabText: {color: '#6d6d78', fontSize: 15, fontWeight: '500'},
  selectedText: {color: '#5542bc'},
  content: {flex: 1},
});

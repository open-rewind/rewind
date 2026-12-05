// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useEffect, useReducer, useRef, useState, useSyncExternalStore, type ReactNode} from 'react';
import {useScrollToTop} from '@react-navigation/native';
import {ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';
import type {Context} from '@openrewind/core';
import type {DiscoveryCard, DiscoverySection} from '@openrewind/music/discovery';
import {isCatalogAccount} from '../../../shared/catalog-ui/accounts';
import ArtworkShelf, {ShelfHeading, ShelfTile} from '../../../rewind-library/ArtworkShelf';
import {useOptionalService} from '../../../shared/rewind-ui/useOptionalService';
import {palette} from '../../../shared/rewind-ui/theme/constants';
import {Icon} from '../../../shared/rewind-ui/components';
import locales from '../../../shared/rewind-ui/locales';

const empty = [] as const;
function CatalogShelf({
  section,
  load,
}: {
  section: DiscoverySection;
  load: NonNullable<DiscoverySection['load']>;
}) {
  const [cards, setCards] = useState<readonly DiscoveryCard[]>();
  const [failure, setFailure] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const request = new AbortController();
    setCards(undefined);
    setFailure(undefined);
    void load(request.signal)
      .then((items) => {
        if (!request.signal.aborted) setCards(items);
      })
      .catch((error: unknown) => {
        if (!request.signal.aborted)
          setFailure(error instanceof Error ? error.message : String(error));
      });
    return () => request.abort();
  }, [load, attempt]);
  return (
    <View>
      <ShelfHeading title={section.title} onPress={section.open} />
      {failure ? (
        <View style={styles.status}>
          <Text style={styles.secondary} selectable>
            {failure}
          </Text>
          <Pressable accessibilityRole="button" onPress={() => setAttempt((v) => v + 1)}>
            <Text style={styles.retry}>{locales.RETRY_ACCOUNT}</Text>
          </Pressable>
        </View>
      ) : !cards ? (
        <ActivityIndicator color={palette.accent} />
      ) : cards.length ? (
        <ArtworkShelf>
          {cards.map((card) => (
            <ShelfTile
              key={card.id}
              title={card.title}
              artwork={card.artwork}
              featured={section.featured}
              onPress={card.open}
            />
          ))}
        </ArtworkShelf>
      ) : (
        <Text style={styles.empty}>{locales.EMPTY_FEED}</Text>
      )}
    </View>
  );
}

export default function DiscoveryFeed({
  ctx,
  sourceId,
  header,
}: {
  ctx: Context;
  sourceId?: string;
  header?: ReactNode;
}) {
  const home = sourceId === undefined;
  const list = useRef<React.ComponentRef<typeof ScrollView>>(null);
  useScrollToTop(list);
  const history = useOptionalService(ctx, 'history');
  const recent = useSyncExternalStore(
    (listener) => {
      const stop = home ? history?.subscribe(listener) : undefined;
      return () => {
        void stop?.();
      };
    },
    () => (home ? history?.snapshot() : undefined) ?? empty,
  );
  const registry = useOptionalService(ctx, 'discovery');
  const sections = useSyncExternalStore(
    (listener) => {
      const stop = registry?.subscribe(listener);
      return () => {
        void stop?.();
      };
    },
    () => registry?.list() ?? empty,
  );
  const accounts = useSyncExternalStore(
    (listener) => {
      const stop = ctx.catalogAccounts.subscribe(listener);
      return () => {
        void stop();
      };
    },
    () => ctx.catalogAccounts.list(),
  );
  useSyncExternalStore(
    (listener) => ctx.ui.subscribe(listener),
    () => ctx.ui.getRevision(),
  );
  const profiles = new Map(
    accounts.map((account) => [account.id, account.snapshot().loginProfile]),
  );
  const [, updateAccount] = useReducer((value: number) => value + 1, 0);
  useEffect(() => {
    const stops = accounts.map((account) => account.subscribe(updateAccount));
    updateAccount();
    return () => {
      for (const stop of stops) stop();
    };
  }, [accounts]);
  const open = (title: string, icon: string, action: () => void, key?: string) => (
    <Pressable
      key={key}
      accessibilityRole="button"
      onPress={action}
      style={({pressed}) => [styles.action, pressed && styles.pressed]}
    >
      <Icon name={icon} color={palette.accent} />
      <Text style={styles.actionText}>{title}</Text>
      <Icon name="chevron-right" size={20} color={palette.secondaryText} />
    </Pressable>
  );
  const matches = (section: DiscoverySection) =>
    home ? section.placement === 'home' : section.sourceId === sourceId;
  const allowed = (section: DiscoverySection) =>
    !section.requiresAccount || profiles.get(section.sourceId)?.userId != null;
  const visible = sections
    .filter((section) => matches(section) && !section.shortcutIcon && allowed(section))
    .sort((a, b) => a.order - b.order);
  const renderSections = () =>
    visible.map((section) =>
      section.load ? (
        <CatalogShelf
          key={JSON.stringify([section.id, profiles.get(section.sourceId)?.userId])}
          section={section}
          load={section.load}
        />
      ) : (
        open(section.title, 'music-note', section.open, section.id)
      ),
    );
  const playlists = accounts
    .filter(isCatalogAccount)
    .filter(
      (account) =>
        (home || account.id === sourceId) && account.home && account.snapshot().playlists?.length,
    );
  const sourceAccount = accounts.find(({id}) => id === sourceId);
  const shortcuts = home
    ? []
    : sections
        .filter(
          (section) =>
            matches(section) && section.shortcutIcon && (allowed(section) || sourceAccount),
        )
        .sort((a, b) => a.order - b.order);
  const sourcePages = home
    ? []
    : ctx.ui.pages('source').filter(({ctx: owner}) => owner.pluginId === sourceId);
  if (home && !visible.length && !recent.length && !playlists.length) {
    const publicShelf = sections
      .filter(
        (section) => section.placement === 'source' && !section.requiresAccount && section.load,
      )
      .sort((a, b) => a.order - b.order)[0];
    if (publicShelf) visible.push(publicShelf);
  }
  return (
    <ScrollView ref={list} contentContainerStyle={styles.feed}>
      {header}
      {shortcuts.length > 0 && (
        <View style={styles.shortcutRow}>
          {shortcuts.map((entry) => (
            <Pressable
              key={entry.id}
              accessibilityRole="button"
              onPress={
                allowed(entry)
                  ? entry.open
                  : () => ctx.ui.navigate(sourceAccount!.page, {login: true})
              }
              style={({pressed}) => [styles.shortcut, pressed && styles.pressed]}
            >
              <Icon name={entry.shortcutIcon!} size={22} color={palette.accent} />
              <Text style={styles.shortcutLabel}>{entry.title}</Text>
            </Pressable>
          ))}
        </View>
      )}
      {sourcePages.map((page) =>
        open(page.title, 'music-note', () => ctx.ui.navigate(page.id), page.id),
      )}
      {home && recent.length > 0 && (
        <View>
          <ShelfHeading
            title={locales.RECENT_PLAY}
            onPress={() => ctx.rewindUi.navigate('MusicHistory')}
          />
          <ArtworkShelf>
            {recent.slice(0, 8).map(({track}) => (
              <ShelfTile
                key={JSON.stringify(track.ref)}
                title={track.title}
                artwork={track.artwork}
                subtitle={track.artists.join(' / ')}
                onPress={() => void ctx.playback.playTrack(track).catch(ctx.rewindUi.reportError)}
              />
            ))}
          </ArtworkShelf>
        </View>
      )}
      {playlists.map((account) => {
        const home = account.home!;
        const {playlists, loginProfile: owner} = account.snapshot();
        return (
          <View key={account.key}>
            <ShelfHeading
              title={sourceId === undefined ? home.label : locales.LIBRARY_PLAYLISTS}
              onPress={() => ctx.rewindUi.navigate('LibraryPlaylists', {sourceId: account.id})}
            />
            <ArtworkShelf>
              {playlists!.slice(0, 8).map((playlist, index) => {
                const item = home.displayPlaylist(playlist);
                return (
                  <ShelfTile
                    key={playlist.id ?? index}
                    title={item.title ?? ''}
                    artwork={item.img}
                    subtitle={item.subtitle}
                    onPress={() => home.openPlaylist(playlist, index, owner)}
                  />
                );
              })}
            </ArtworkShelf>
          </View>
        );
      })}
      {renderSections()}
      {!header &&
        !shortcuts.length &&
        !sourcePages.length &&
        !visible.length &&
        !recent.length &&
        !playlists.length && <Text style={styles.empty}>{locales.EMPTY_FEED}</Text>}
    </ScrollView>
  );
}
const styles = StyleSheet.create({
  feed: {gap: 16, paddingBottom: 20},
  shortcutRow: {marginHorizontal: 20, flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  shortcut: {
    flexBasis: '47%',
    minHeight: 64,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
    gap: 4,
    backgroundColor: palette.surface,
    borderRadius: 12,
  },
  shortcutLabel: {color: palette.text, fontSize: 14, textAlign: 'center'},
  action: {
    marginHorizontal: 20,
    padding: 12,
    minHeight: 60,
    gap: 12,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: palette.surface,
  },
  actionText: {flex: 1, color: palette.text, fontSize: 17, fontWeight: '600'},
  status: {marginHorizontal: 20, gap: 4},
  secondary: {color: palette.secondaryText},
  retry: {color: palette.accent, paddingVertical: 12},
  empty: {color: palette.secondaryText, marginHorizontal: 20, marginTop: 12},
  pressed: {opacity: 0.7},
});

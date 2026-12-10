// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useEffect, useReducer, useRef, useState, useSyncExternalStore, type ReactNode} from 'react';
import {useScrollToTop} from '@react-navigation/native';
import {ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';
import Animated, {useAnimatedScrollHandler, useSharedValue} from 'react-native-reanimated';
import type {Context} from '@openrewind/core';
import type {
  DiscoveryCard,
  DiscoveryContribution,
  DiscoverySection,
  SourceShortcut,
} from '@openrewind/music/discovery';
import {isCatalogAccount} from '../../../shared/catalog-ui/accounts';
import ArtworkShelf, {ShelfHeading, ShelfTile} from '../../../rewind-library/ArtworkShelf';
import {useOptionalService} from '../../../shared/rewind-ui/useOptionalService';
import {useDisplayColors} from '../../../shared/rewind-ui/theme/useDisplayColors';
import ScopeChips from '../../../shared/rewind-ui/components/ScopeChips';
import CollapsingHeader, {
  LargeHeading,
} from '../../../shared/rewind-ui/components/CollapsingHeader';
import Artwork from '../../../shared/rewind-ui/components/Artwork';
import {Icon} from '../../../shared/rewind-ui/components';
import locales from '../../../shared/rewind-ui/locales';
import {sourceIds} from '../../../shared/catalog-ui/services/sourceIds';
import DeviceScope from './DeviceScope';

const empty = [] as const;
function CatalogShelf({
  section,
  load,
  provenance,
}: {
  section: DiscoverySection;
  load: NonNullable<DiscoverySection['load']>;
  provenance?: string;
}) {
  const colors = useDisplayColors();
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
      {!!provenance && (
        <Text style={[styles.provenance, {color: colors.secondaryText}]}>来自 {provenance}</Text>
      )}
      <ShelfHeading title={section.title} onPress={section.open} />
      {failure ? (
        <View style={styles.status}>
          <Text style={{color: colors.secondaryText}} selectable>
            {failure}
          </Text>
          <Pressable accessibilityRole="button" onPress={() => setAttempt((v) => v + 1)}>
            <Text style={[styles.retry, {color: colors.accent}]}>{locales.RETRY_ACCOUNT}</Text>
          </Pressable>
        </View>
      ) : !cards ? (
        <ActivityIndicator color={colors.accent} />
      ) : cards.length ? (
        <ArtworkShelf>
          {cards.map((card) => (
            <ShelfTile
              key={card.id}
              title={card.title}
              artwork={card.artwork}
              featured={section.slot === 'personalized'}
              onPress={card.open}
            />
          ))}
        </ArtworkShelf>
      ) : (
        <Text style={[styles.empty, {color: colors.secondaryText}]}>{locales.EMPTY_FEED}</Text>
      )}
    </View>
  );
}

export default function DiscoveryFeed({
  ctx,
  sourceId,
  header,
  actions,
}: {
  ctx: Context;
  sourceId?: string;
  header?: ReactNode;
  actions?: ReactNode;
}) {
  const colors = useDisplayColors();
  const home = sourceId === undefined;
  const [selection, setSelection] = useState('');
  const sourceRegistry = useOptionalService(ctx, 'sources');
  const enabled = useSyncExternalStore(
    (listener) => sourceRegistry?.subscribe(listener) ?? (() => {}),
    () => sourceRegistry?.list() ?? empty,
  );
  const scope = sourceId ?? (enabled.some(({id}) => id === selection) ? selection : '');
  const device = enabled.find(({id}) => id === sourceIds.local && id === scope);
  const offset = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler(({contentOffset}) => offset.set(contentOffset.y));
  const list = useRef<React.ComponentRef<typeof ScrollView>>(null);
  useScrollToTop(list);
  const history = useOptionalService(ctx, 'history');
  const historyEntries = useSyncExternalStore(
    (listener) => {
      const stop = home ? history?.subscribe(listener) : undefined;
      return () => {
        void stop?.();
      };
    },
    () => (home ? history?.snapshot() : undefined) ?? empty,
  );
  const recent = historyEntries.filter(
    ({track}) =>
      (!scope || track.ref.sourceId === scope) && enabled.some(({id}) => id === track.ref.sourceId),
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
      style={({pressed}) => [
        styles.action,
        {backgroundColor: pressed ? colors.elevated : colors.bar},
      ]}
    >
      <Icon name={icon} color={colors.accent} />
      <Text style={[styles.actionText, {color: colors.text}]}>{title}</Text>
      <Icon name="chevron-right" size={20} color={colors.secondaryText} />
    </Pressable>
  );
  const matches = (section: DiscoveryContribution) =>
    (!scope || section.sourceId === scope) && enabled.some(({id}) => id === section.sourceId);
  const allowed = (section: DiscoveryContribution) =>
    !section.requiresAccount || profiles.get(section.sourceId)?.userId != null;
  const visible = sections
    .filter(
      (section): section is DiscoverySection =>
        'slot' in section && section.slot !== 'categories' && matches(section) && allowed(section),
    )
    .sort((a, b) => a.order - b.order);
  const renderSections = () =>
    visible.map((section) =>
      section.load ? (
        <CatalogShelf
          key={JSON.stringify([section.id, profiles.get(section.sourceId)?.userId])}
          section={section}
          load={section.load}
          provenance={!scope ? enabled.find(({id}) => id === section.sourceId)?.name : undefined}
        />
      ) : (
        open(section.title, 'music-note', section.open, section.id)
      ),
    );
  const playlists = accounts
    .filter(isCatalogAccount)
    .filter(
      (account) => account.id === scope && account.home && account.snapshot().playlists?.length,
    );
  const sourceAccount = accounts.find(({id}) => id === scope);
  const shortcuts = !scope
    ? []
    : sections
        .filter(
          (section): section is SourceShortcut =>
            'icon' in section && matches(section) && (allowed(section) || !!sourceAccount),
        )
        .sort((a, b) => a.order - b.order);
  const sourcePages = !scope
    ? []
    : ctx.ui.pages('source').filter(({ctx: owner}) => owner.pluginId === scope);
  const scopeHeader = home && (
    <>
      <LargeHeading title={locales.HOME_TAB} actions={actions} />
      <ScopeChips
        label={locales.SOURCES}
        items={[
          {id: '', name: '全部'},
          ...enabled.map(({id, name}) => ({id, name: id === sourceIds.local ? '本地' : name})),
        ]}
        selected={scope}
        onChange={(id) => {
          setSelection(id);
          offset.set(0);
          list.current?.scrollTo({y: 0, animated: false});
        }}
      />
    </>
  );
  if (device && home) return <DeviceScope ctx={ctx} header={scopeHeader} source={device} />;
  return (
    <View style={styles.root}>
      <Animated.ScrollView
        ref={list}
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={styles.feed}
      >
        {scopeHeader}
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
                style={({pressed}) => [
                  styles.shortcut,
                  {backgroundColor: pressed ? colors.elevated : colors.bar},
                ]}
              >
                <Icon name={entry.icon} size={20} color={colors.accent} />
                <Text style={[styles.shortcutLabel, {color: colors.text}]}>{entry.title}</Text>
              </Pressable>
            ))}
          </View>
        )}
        {sourcePages.map((page) =>
          open(page.title, 'music-note', () => ctx.ui.navigate(page.id), page.id),
        )}
        {home && recent.length > 0 && (
          <View>
            <View style={styles.quickGrid}>
              {recent.slice(0, 6).map(({track}) => (
                <Pressable
                  key={JSON.stringify(track.ref)}
                  accessibilityRole="button"
                  onPress={() => void ctx.playback.playTrack(track).catch(ctx.rewindUi.reportError)}
                  style={({pressed}) => [
                    styles.quickCard,
                    {backgroundColor: pressed ? colors.elevated : colors.bar},
                  ]}
                >
                  <Artwork uri={track.artwork} style={styles.quickCover} />
                  <Text numberOfLines={2} style={[styles.quickTitle, {color: colors.text}]}>
                    {track.title}
                  </Text>
                </Pressable>
              ))}
            </View>
            <ShelfHeading title="继续聆听" onPress={() => ctx.rewindUi.navigate('MusicHistory')} />
            <ArtworkShelf>
              {recent.slice(0, 8).map(({track}) => (
                <ShelfTile
                  key={JSON.stringify(track.ref)}
                  title={track.title}
                  artwork={track.artwork}
                  subtitle={[
                    track.artists.join(' / '),
                    !scope && enabled.find(({id}) => id === track.ref.sourceId)?.name,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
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
          !playlists.length && (
            <Text style={[styles.empty, {color: colors.secondaryText}]}>
              {enabled.length ? locales.EMPTY_FEED : locales.NO_SOURCES}
            </Text>
          )}
      </Animated.ScrollView>
      {home && <CollapsingHeader title={locales.HOME_TAB} offset={offset} />}
    </View>
  );
}
const styles = StyleSheet.create({
  root: {flex: 1},
  feed: {gap: 12, paddingBottom: 20},
  shortcutRow: {marginHorizontal: 20, flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  shortcut: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
    gap: 4,
    borderRadius: 999,
  },
  shortcutLabel: {fontSize: 13, textAlign: 'center'},
  action: {
    marginHorizontal: 20,
    padding: 12,
    minHeight: 60,
    gap: 12,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
  },
  actionText: {flex: 1, fontSize: 17, fontWeight: '600'},
  status: {marginHorizontal: 20, gap: 4},
  retry: {paddingVertical: 12},
  empty: {marginHorizontal: 20, marginTop: 12},
  provenance: {marginHorizontal: 20, fontSize: 12, marginBottom: -9},
  quickGrid: {flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 20, gap: 8},
  quickCard: {
    width: '48.7%',
    minHeight: 52,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  quickCover: {width: 52, height: 52},
  quickTitle: {flex: 1, fontSize: 13, fontWeight: '700', paddingRight: 4},
});

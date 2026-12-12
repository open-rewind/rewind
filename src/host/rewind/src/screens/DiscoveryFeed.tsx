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
import DeviceScope from './DeviceScope';
import LinearGradient from 'react-native-linear-gradient';
import type {Track} from '@openrewind/music';
import {groupRecordings} from '../../../search/results/recordings';
import {errorMessage} from '../../../shared/rewind-ui/utils/types';
import CollapsingHeader, {
  LargeHeading,
} from '../../../shared/rewind-ui/components/CollapsingHeader';
import Artwork from '../../../shared/rewind-ui/components/Artwork';
import {Icon} from '../../../shared/rewind-ui/components';
import locales from '../../../shared/rewind-ui/locales';
import {sourceIds} from '../../../shared/catalog-ui/services/sourceIds';
const empty = [] as const;
function CatalogShelf({
  section,
  load,
  provenance,
  promote,
  beforeShelf,
}: {
  beforeShelf?: ReactNode;
  promote?: Context;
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
  const first = cards?.[0];
  const source = promote?.sources.get(section.sourceId);
  const playlistId = first?.playlistId;
  const featured = promote && playlistId && source?.playlists && first && (
    <FeaturedPlaylist
      ctx={promote}
      key={playlistId}
      title={first.title}
      subtitle={[section.title, source.name].join(' · ')}
      artwork={first.artwork}
      open={first.open}
      tracks={async (signal) => {
        const tracks = await source.playlists!.tracks(playlistId, {signal});
        if (source !== promote.sources.get(section.sourceId)) throw new Error('音源已变更');
        return tracks;
      }}
    />
  );
  const remaining = cards?.slice(featured ? 1 : 0);
  return (
    <>
      {featured}
      {beforeShelf}
      {!(featured && !remaining?.length) && (
        <View>
          {!!provenance && (
            <Text style={[styles.provenance, {color: colors.secondaryText}]}>
              来自 {provenance}
            </Text>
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
          ) : remaining?.length ? (
            <ArtworkShelf>
              {remaining.map((card) => (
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
      )}
    </>
  );
}

function FeaturedPlaylist({
  ctx,
  title,
  subtitle,
  artwork,
  open,
  tracks,
}: {
  ctx: Context;
  title: string;
  subtitle: string;
  artwork?: string;
  open(): void;
  tracks(signal: AbortSignal): Promise<readonly Track[]>;
}) {
  const request = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  useEffect(() => () => request.current?.abort(), []);
  async function play() {
    if (request.current) return;
    const abort = new AbortController();
    request.current = abort;
    setBusy(true);
    setError(undefined);
    const initial = ctx.queue.snapshot().currentId;
    try {
      const items = await tracks(abort.signal);
      if (abort.signal.aborted || ctx.queue.snapshot().currentId !== initial) return;
      if (!items.length) throw new Error('歌单暂无歌曲');
      ctx.queue.replace(items, 0, {contextTitle: title, shuffle: false});
      await ctx.playback.play();
    } catch (reason) {
      if (!abort.signal.aborted) setError(errorMessage(reason));
    } finally {
      request.current = null;
      if (!abort.signal.aborted) setBusy(false);
    }
  }
  return (
    <View style={styles.feature}>
      <Artwork uri={artwork} style={StyleSheet.absoluteFill} iconSize={44} />
      <LinearGradient
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
        colors={['#00000004', '#00000040', '#090910eb']}
        locations={[0, 0.36, 1]}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title + '，打开歌单'}
        onPress={open}
        style={({pressed}) => [StyleSheet.absoluteFill, pressed && {backgroundColor: '#0002'}]}
      />
      <View pointerEvents="box-none" style={styles.featureFooter}>
        <View pointerEvents="none" style={{flex: 1}}>
          <Text
            style={styles.featureTitle}
            numberOfLines={2}
            adjustsFontSizeToFit
            minimumFontScale={0.75}
          >
            {title}
          </Text>
          <Text accessibilityLiveRegion="polite" style={styles.featureSub} numberOfLines={2}>
            {error ?? subtitle}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{busy}}
          accessibilityLabel={(error ? '重试播放' : '播放') + title}
          onPress={play}
          style={({pressed}) => [styles.play, pressed && {opacity: 0.78}]}
        >
          {busy ? (
            <ActivityIndicator color="#18191e" />
          ) : (
            <Icon name={error ? 'refresh' : 'play'} size={32} color="#18191e" />
          )}
        </Pressable>
      </View>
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
  const playlistsService = useOptionalService(ctx, 'playlists');
  const localLists = useSyncExternalStore(
    (notify) => {
      const stop = playlistsService?.subscribe(notify);
      return () => void stop?.();
    },
    () => playlistsService?.snapshot() ?? empty,
  );
  const sourceRegistry = useOptionalService(ctx, 'sources');
  const enabled = useSyncExternalStore(
    (listener) => sourceRegistry?.subscribe(listener) ?? (() => {}),
    () => sourceRegistry?.list() ?? empty,
  );
  const scope = sourceId;
  const device = enabled.find(({id}) => id === sourceIds.local);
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
  const historyTracks = historyEntries.flatMap(({track}) =>
    enabled.some(({id}) => id === track.ref.sourceId) ? [track] : [],
  );
  const grouped = groupRecordings(historyTracks);
  const recent = historyTracks
    .filter((track) => !grouped.has(track) || grouped.get(track)?.[0] === track)
    .slice(0, 10);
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
  const historyShelf = home && recent.length > 0 && (
    <View>
      <ShelfHeading title="继续收听" onPress={() => ctx.rewindUi.navigate('MusicHistory')} />
      <ArtworkShelf>
        {recent.map((track, index) => (
          <ShelfTile
            key={JSON.stringify(track.ref)}
            title={track.title}
            artwork={track.artwork}
            subtitle={track.artists.join(' / ')}
            onPress={() => {
              ctx.queue.replace(recent, index, {contextTitle: '最近播放', shuffle: false});
              void ctx.playback.play().catch(ctx.rewindUi.reportError);
            }}
          />
        ))}
      </ArtworkShelf>
    </View>
  );
  const renderSections = () =>
    visible.map((section, index) =>
      section.load ? (
        <CatalogShelf
          key={JSON.stringify([section.id, profiles.get(section.sourceId)?.userId])}
          promote={home && !feature && index === 0 ? ctx : undefined}
          beforeShelf={index === 0 ? historyShelf : undefined}
          section={section}
          load={section.load}
          provenance={!scope ? enabled.find(({id}) => id === section.sourceId)?.name : undefined}
        />
      ) : (
        open(section.title, 'music-note', section.open, section.id)
      ),
    );
  const homeAccounts = accounts
    .filter(isCatalogAccount)
    .filter(
      (account) =>
        account.home &&
        account.snapshot().loginProfile &&
        account.snapshot().playlists?.length &&
        enabled.some(({id}) => id === account.id) &&
        (!scope || account.id === scope),
    )
    .sort((a, b) => (a.home?.order ?? 0) - (b.home?.order ?? 0));
  const sourceAccount = accounts.find(({id}) => id === scope);
  const localList = localLists.find(
    (list) =>
      list.tracks.length && list.tracks.some((t) => enabled.some((s) => s.id === t.ref.sourceId)),
  );
  const account = homeAccounts.find((a) => ctx.sources.get(a.id)?.playlists);
  const profile = account?.snapshot().loginProfile;
  const online = account
    ?.snapshot()
    .playlists?.find((item) => item.id != null || item.dissid != null);
  const info = online && account?.home?.displayPlaylist(online, profile);
  const feature = localList
    ? {
        id: 'local/' + localList.id,
        title: localList.title,
        subtitle: '回听 · ' + localList.tracks.length + ' 首',
        artwork: localList.artwork ?? localList.tracks.find((t) => t.artwork)?.artwork,
        open: () =>
          ctx.rewindUi.navigate('PlaylistPage', {
            sourceId: sourceIds.local,
            id: localList.id,
            title: localList.title,
            artwork: localList.artwork,
          }),
        tracks: async () => localList.tracks,
      }
    : account && online && info
      ? {
          id: JSON.stringify([account.id, profile?.userId, online.dissid ?? online.id]),
          title: info.title || '我的歌单',
          subtitle: [account.home!.label, info.subtitle].filter(Boolean).join(' · '),
          artwork: info.img,
          open: () =>
            account.home!.openPlaylist(
              online,
              account.snapshot().playlists!.indexOf(online),
              profile,
            ),
          tracks: async (signal: AbortSignal) => {
            const source = ctx.sources.get(account.id);
            if (!source?.playlists) throw new Error('音源已停用');
            const tracks = await source.playlists.tracks(String(online.dissid ?? online.id), {
              signal,
            });
            if (
              account.snapshot().loginProfile !== profile ||
              source !== ctx.sources.get(account.id)
            )
              throw new Error('音源或账号已变更');
            return tracks;
          },
        }
      : undefined;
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
  if (scope === sourceIds.local && device)
    return <DeviceScope ctx={ctx} source={device} header={header} />;
  return (
    <View style={styles.root}>
      <Animated.ScrollView
        ref={list}
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={styles.feed}
      >
        {home && <LargeHeading title={locales.HOME_TAB} actions={actions} />}
        {home && feature && <FeaturedPlaylist key={feature.id} ctx={ctx} {...feature} />}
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
        {!visible[0]?.load && historyShelf}
        {renderSections()}
        {home && !feature && !recent.length && (
          <>
            {device && open('设备文件', 'cellphone', () => ctx.rewindUi.navigate('LocalMusic'))}
            {open('连接音源', 'account-circle-outline', () => ctx.rewindUi.navigate('Settings'))}
          </>
        )}
        {homeAccounts.map((account) => {
          const homeAdapter = account.home!;
          const {playlists: listItems, loginProfile: owner} = account.snapshot();
          const remaining = listItems!
            .map((playlist, index) => ({playlist, index}))
            .filter(({playlist}) => !home || localList || playlist !== online);
          if (!remaining.length) return null;
          return (
            <View key={account.key}>
              <ShelfHeading
                title={sourceId === undefined ? homeAdapter.label : locales.LIBRARY_PLAYLISTS}
                onPress={() => ctx.rewindUi.navigate('LibraryPlaylists', {sourceId: account.id})}
              />
              <ArtworkShelf>
                {remaining.slice(0, 8).map(({playlist, index}) => {
                  const item = homeAdapter.displayPlaylist(playlist);
                  return (
                    <ShelfTile
                      key={playlist.id ?? index}
                      title={item.title ?? ''}
                      artwork={item.img}
                      subtitle={item.subtitle}
                      onPress={() => homeAdapter.openPlaylist(playlist, index, owner)}
                    />
                  );
                })}
              </ArtworkShelf>
            </View>
          );
        })}
        {home &&
          !!(recent.length || feature) &&
          device &&
          open('设备文件', 'cellphone', () => ctx.rewindUi.navigate('LocalMusic'))}
      </Animated.ScrollView>
      {home && <CollapsingHeader title={locales.HOME_TAB} offset={offset} actions={actions} />}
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
  feature: {
    marginHorizontal: 20,
    aspectRatio: 1.78,
    maxHeight: 320,
    borderRadius: 18,
    overflow: 'hidden',
    justifyContent: 'flex-end',
  },
  featureFooter: {flexDirection: 'row', gap: 12, alignItems: 'center', padding: 20},
  featureTitle: {fontSize: 26, fontWeight: '800', color: '#fff', letterSpacing: -0.4},
  featureSub: {fontSize: 13, color: '#ffffffe0', marginTop: 5, fontWeight: '600'},
  play: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
});

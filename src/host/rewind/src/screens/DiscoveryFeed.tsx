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
} from '@openrewind/music/discovery';
import ArtworkShelf, {ShelfHeading, ShelfTile} from '../../../rewind-library/ArtworkShelf';
import {useOptionalService} from '../../../shared/rewind-ui/useOptionalService';
import {useDisplayColors} from '../../../shared/rewind-ui/theme/useDisplayColors';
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
const empty = [] as const;
function CatalogShelf({
  section,
  load,
  promote,
  beforeShelf,
}: {
  beforeShelf?: ReactNode;
  promote?: Context;
  section: DiscoverySection;
  load: NonNullable<DiscoverySection['load']>;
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
      subtitle={section.title}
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
            textBreakStrategy="balanced"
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

export default function DiscoveryFeed({ctx, actions}: {ctx: Context; actions?: ReactNode}) {
  const colors = useDisplayColors();
  const sourceRegistry = useOptionalService(ctx, 'sources');
  const enabled = useSyncExternalStore(
    (listener) => sourceRegistry?.subscribe(listener) ?? (() => {}),
    () => sourceRegistry?.list() ?? empty,
  );
  const offset = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler(({contentOffset}) => offset.set(contentOffset.y));
  const list = useRef<React.ComponentRef<typeof ScrollView>>(null);
  useScrollToTop(list);
  const history = useOptionalService(ctx, 'history');
  const historyEntries = useSyncExternalStore(
    (listener) => {
      const stop = history?.subscribe(listener);
      return () => {
        void stop?.();
      };
    },
    () => history?.snapshot() ?? empty,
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
    enabled.some(({id}) => id === section.sourceId);
  const allowed = (section: DiscoveryContribution) =>
    !section.requiresAccount || profiles.get(section.sourceId)?.userId != null;
  const visible = sections
    .filter(
      (section): section is DiscoverySection =>
        'slot' in section && section.slot !== 'categories' && matches(section) && allowed(section),
    )
    .sort((a, b) => a.order - b.order);
  const historyShelf = historyEntries.length > 0 && (
    <View>
      <ShelfHeading
        title={recent.length ? '继续收听' : '最近播放'}
        onPress={() => ctx.rewindUi.navigate('MusicHistory')}
      />
      {recent.length > 0 && (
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
      )}
    </View>
  );
  const renderSections = () =>
    visible.map((section, index) =>
      section.load ? (
        <CatalogShelf
          key={JSON.stringify([section.id, profiles.get(section.sourceId)?.userId])}
          promote={index === 0 ? ctx : undefined}
          beforeShelf={index === 0 ? historyShelf : undefined}
          section={section}
          load={section.load}
        />
      ) : (
        open(section.title, 'music-note', section.open, section.id)
      ),
    );
  return (
    <View style={styles.root}>
      <Animated.ScrollView
        ref={list}
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={styles.feed}
      >
        <LargeHeading title={locales.HOME_TAB} actions={actions} />
        {!visible[0]?.load && historyShelf}
        {renderSections()}
        {!visible.length && !historyShelf && (
          <Text style={[styles.empty, {color: colors.secondaryText}]}>{locales.EMPTY_FEED}</Text>
        )}
      </Animated.ScrollView>
      <CollapsingHeader title={locales.HOME_TAB} offset={offset} actions={actions} />
    </View>
  );
}
const styles = StyleSheet.create({
  root: {flex: 1},
  feed: {gap: 12, paddingBottom: 20},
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

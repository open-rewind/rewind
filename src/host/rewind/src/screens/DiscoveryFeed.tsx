// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useEffect, useReducer, useRef, useState, useSyncExternalStore} from 'react';
import {useScrollToTop} from '@react-navigation/native';
import {ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';
import type {Context} from '@openrewind/core';
import type {NeteaseCatalog} from '@openrewind/music';
import ArtworkShelf, {ShelfHeading, ShelfTile} from '../../../rewind-library/ArtworkShelf';
import {officialCatalog} from '../../../shared/catalog-ui/services/officialCatalog';
import {neteaseArtwork} from '../../../shared/catalog-ui/services/netease/artwork';
import {useOptionalService} from '../../../shared/rewind-ui/useOptionalService';
import {palette} from '../../../shared/rewind-ui/theme/constants';
import {Icon} from '../../../shared/rewind-ui/components';
import locales from '../../../shared/rewind-ui/locales';
import type {NavigateArgs} from '../../../shared/rewind-ui/navigation/types';

const empty = [] as const;
const shelves = {
  recommended: {title: locales.RECOMMEND, page: 'MusicRecommend'},
  charts: {title: locales.CHARTS, page: 'Charts'},
  popular: {title: locales.HOT_PLAYLISTS, page: 'HotPlaylist'},
  radio: {title: locales.RADIOS, page: 'Radio'},
} as const;
type ShelfKind = keyof typeof shelves;
interface Card {
  id: string;
  title: string;
  artwork?: string;
  route: NavigateArgs;
}

async function readShelf(api: NeteaseCatalog, kind: ShelfKind): Promise<Card[]> {
  if (kind === 'radio') {
    const response = await api.radio_hot(0, 8);
    if (response.code !== 200 || !response.djRadios)
      throw new Error(response.message || String(response.code));
    return response.djRadios.map((item) => ({
      id: String(item.id),
      title: item.name,
      artwork: neteaseArtwork(item.picUrl, 360),
      route: ['RadioDetail', {item}],
    }));
  }
  let playlists;
  if (kind === 'recommended') {
    const response = await api.recommend_playlists();
    if (response.code !== 200 || !response.recommend)
      throw new Error(response.message || String(response.code));
    playlists = response.recommend;
  } else if (kind === 'charts') {
    const response = await api.charts();
    if (response.code !== 200 || !response.list)
      throw new Error(response.message || String(response.code));
    playlists = response.list;
  } else {
    const response = await api.topPlaylist({limit: 8});
    if (response.code !== 200 || !response.playlists)
      throw new Error(response.message || String(response.code));
    playlists = response.playlists;
  }
  return playlists.slice(0, 8).flatMap((playlist): Card[] =>
    playlist.id == null || !playlist.name
      ? []
      : [
          {
            id: String(playlist.id),
            title: playlist.name,
            artwork: neteaseArtwork(
              playlist.coverImgUrl ||
                (typeof playlist.picUrl === 'string' ? playlist.picUrl : undefined),
              360,
            ),
            route: ['Playlist', {api: 'netEase', playlist, isTopList: kind === 'charts'}],
          },
        ],
  );
}

function CatalogShelf({ctx, api, kind}: {ctx: Context; api: NeteaseCatalog; kind: ShelfKind}) {
  const [cards, setCards] = useState<Card[]>();
  const [failure, setFailure] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const request = new AbortController();
    setCards(undefined);
    setFailure(undefined);
    void readShelf(api.withSignal(request.signal), kind)
      .then((items) => {
        if (!request.signal.aborted) setCards(items);
      })
      .catch((error: unknown) => {
        if (!request.signal.aborted)
          setFailure(error instanceof Error ? error.message : String(error));
      });
    return () => request.abort();
  }, [api, kind, attempt]);
  const {page, title} = shelves[kind];
  return (
    <View>
      <ShelfHeading title={title} onPress={() => ctx.rewindUi.navigate(page)} />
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
              featured={kind === 'recommended'}
              onPress={() => ctx.rewindUi.navigate(...card.route)}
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
  tab,
}: {
  ctx: Context;
  tab: 'home' | 'discover' | 'radio';
}) {
  const list = useRef<React.ComponentRef<typeof ScrollView>>(null);
  useScrollToTop(list);
  const history = useOptionalService(ctx, 'history');
  const radio = useOptionalService(ctx, 'personalRadio');
  const recent = useSyncExternalStore(
    (listener) => {
      const stop = history?.subscribe(listener);
      return () => {
        void stop?.();
      };
    },
    () => history?.snapshot() ?? empty,
  );
  const source = useSyncExternalStore(
    (listener) => {
      const stop = ctx.sources.subscribe(listener);
      return () => {
        void stop();
      };
    },
    () => ctx.sources.get('org.openrewind.netease'),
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
  const profile = accounts.find(({key}) => key === 'netEase')?.snapshot().loginProfile;
  const [, updateAccount] = useReducer((value: number) => value + 1, 0);
  useEffect(() => {
    const stops = accounts.map((account) => account.subscribe(updateAccount));
    updateAccount();
    return () => {
      for (const stop of stops) stop();
    };
  }, [accounts]);
  const catalog = officialCatalog(source);
  const showShelf = (kind: ShelfKind) =>
    catalog?.kind === 'netease' && ctx.ui.pages().some(({id}) => id === shelves[kind].page) ? (
      <CatalogShelf
        key={kind + String(profile?.userId ?? '')}
        ctx={ctx}
        kind={kind}
        api={catalog.api}
      />
    ) : null;
  const open = (title: string, icon: string, action: () => void) => (
    <Pressable
      accessibilityRole="button"
      onPress={action}
      style={({pressed}) => [styles.action, pressed && styles.pressed]}
    >
      <Icon name={icon} color={palette.accent} />
      <Text style={styles.actionText}>{title}</Text>
      <Icon name="chevron-right" size={20} color={palette.secondaryText} />
    </Pressable>
  );
  const homePlaylists = accounts.filter(
    (account) => account.home && account.snapshot().playlists?.length,
  );
  return (
    <ScrollView ref={list} contentContainerStyle={styles.feed}>
      {tab === 'home' && (
        <>
          {profile && showShelf('recommended')}
          {recent.length > 0 && (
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
                    onPress={() =>
                      void ctx.playback.playTrack(track).catch(ctx.rewindUi.reportError)
                    }
                  />
                ))}
              </ArtworkShelf>
            </View>
          )}
          {homePlaylists.map((account) => {
            const home = account.home!;
            const {playlists, loginProfile: owner} = account.snapshot();
            return (
              <View key={account.key}>
                <ShelfHeading
                  title={home.label}
                  onPress={() => ctx.rewindUi.navigate('LibraryPlaylists')}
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
          {!profile &&
            !recent.length &&
            !homePlaylists.length &&
            (showShelf('popular') || <Text style={styles.empty}>{locales.EMPTY_FEED}</Text>)}
        </>
      )}
      {tab === 'discover' &&
        (catalog?.kind === 'netease' ? (
          <>
            {showShelf('popular')}
            {showShelf('charts')}
            {profile &&
              open(locales.SUB_NEW_SONGS, 'music-note', () => ctx.rewindUi.navigate('SubNewSongs'))}
          </>
        ) : (
          <Text style={styles.empty}>{locales.EMPTY_FEED}</Text>
        ))}
      {tab === 'radio' && (
        <>
          {radio && open(locales.PRIVATE_FM, 'radio-tower', () => radio.toggle())}
          {showShelf('radio') || (!radio && <Text style={styles.empty}>{locales.EMPTY_FEED}</Text>)}
        </>
      )}
    </ScrollView>
  );
}
const styles = StyleSheet.create({
  feed: {gap: 16, paddingBottom: 20},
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

// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useEffect, useState, useSyncExternalStore} from 'react';
import {
  ActivityIndicator,
  FlatList,
  Linking,
  Pressable,
  Share,
  StyleSheet,
  View,
} from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import type {ArtistRoute, CatalogPageTarget, MusicSource} from '@openrewind/music';
import {getContext} from '../rewind-ui/runtime';
import {Icon, TextButton} from '../rewind-ui/components';
import MediaRow from '../rewind-ui/components/MediaRow';
import Text from '../rewind-ui/components/Text';
import OverflowMenu from '../rewind-ui/features/tracks/OverflowMenu';
import {pausePlayback} from '../rewind-ui/player/commands';
import {showTrackDetails} from '../rewind-ui/modals/commands';
import {errorMessage} from '../rewind-ui/utils/types';
import type {ScreenProps} from '../rewind-ui/navigation/types';
import locales from '../rewind-ui/locales';
import CollectionFavorite from '../../rewind-library/CollectionFavorite';
import {fromTrack} from './services/cordisTracks';
import {CollectionOverview, CollectionTransport, useCollectionArtwork} from './CollectionHeader';
import ArtworkShelf, {ShelfTile} from '../../rewind-library/ArtworkShelf';
import {useDisplayColors} from '../rewind-ui/theme/useDisplayColors';
import {trackKey} from '../../music-library';
import time from '../rewind-ui/utils/timeFormatter';

function useSection<T>(id: string, read?: (id: string, signal: AbortSignal) => Promise<T>) {
  const [result, setResult] = useState<{value?: T; error?: string}>();
  const [attempt, retry] = useState(0);
  useEffect(() => {
    setResult(undefined);
    if (!read) return;
    const request = new AbortController();
    const {signal} = request;
    void read(id, signal).then(
      (value) => {
        if (!signal.aborted) setResult({value});
      },
      (error: unknown) => {
        if (!signal.aborted) setResult({error: errorMessage(error)});
      },
    );
    return () => request.abort();
  }, [id, read, attempt]);
  return {value: result?.value, error: result?.error, retry: () => retry((value) => value + 1)};
}

export default function ArtistPage({route, navigation}: ScreenProps<'ArtistPage'>) {
  const {sources} = getContext();
  const {sourceId, id} = route.params;
  const source = useSyncExternalStore(
    (listener) => {
      const stop = sources.subscribe(listener);
      return () => void stop();
    },
    () => sources.get(sourceId),
  );
  return (
    <ArtistDetails
      key={JSON.stringify([sourceId, id])}
      source={source}
      preview={route.params}
      goBack={navigation.goBack}
    />
  );
}

function ArtistDetails({
  source,
  preview,
  goBack,
}: {
  source?: MusicSource;
  preview: ArtistRoute;
  goBack(): void;
}) {
  const ctx = getContext();
  const {id, sourceId} = preview;
  const adapter = source?.artistDetails;
  const artist = useSection(id, adapter?.read);
  const albums = useSection(id, adapter?.albums);
  const videos = useSection(id, adapter?.videos);
  const [showAll, setShowAll] = useState(false);
  const [alternative, setAlternative] = useState<{title: string; page: CatalogPageTarget}>();
  const title = artist.value?.title ?? preview.title ?? '艺人';
  const artwork = artist.value?.artwork ?? preview.artwork;
  const tracks = artist.value?.tracks ?? [];
  const webUrl = artist.value?.webUrl;
  const colors = useDisplayColors();
  const artworkColors = useCollectionArtwork(artwork);
  const insets = useSafeAreaInsets();
  const [scrolled, setScrolled] = useState(false);
  const report = ctx.rewindUi.reportError;
  const recent = useSyncExternalStore(
    (notify) => ctx.playback.subscribe(notify),
    () => {
      const value = ctx.playback.snapshot();
      return value.entry && (value.status === 'playing' || value.status === 'paused')
        ? JSON.stringify([trackKey(value.entry.track.ref), value.status === 'playing'])
        : '';
    },
  );
  const [playingTrack, playing] = recent ? (JSON.parse(recent) as [string, boolean]) : [];
  const sources = useSyncExternalStore(
    (notify) => ctx.sources.subscribe(notify),
    () => ctx.sources.list(),
  );
  const normalize = (value: string) => value.normalize('NFKC').trim().toLocaleLowerCase();
  const primaryName = (value: string) =>
    normalize(
      value
        .replace(/\s*[（(][^）)]*[）)]\s*/g, ' ')
        .split(/[·/]/)
        .map((part) => part.trim())
        .find(Boolean) ?? value,
    );
  useEffect(() => {
    const request = new AbortController();
    setAlternative(undefined);
    if (!artist.value?.title) return;
    const expected = primaryName(title);
    const alt = sources.filter(
      ({id, entities}) => sourceId !== id && entities?.kinds.includes('singers'),
    );
    void Promise.allSettled(
      alt.map(async (provider) => {
        const result = await provider.entities!.search('singers', title, {
          signal: request.signal,
          offset: 0,
        });
        const match = result.items.find(
          (item) =>
            normalize(item.title) === normalize(title) || primaryName(item.title) === expected,
        );
        if (match?.page) return {title: provider.name, page: match.page};
      }),
    ).then((results) => {
      if (request.signal.aborted) return;
      const found = results.find((result) => result.status === 'fulfilled' && result.value);
      if (found?.status === 'fulfilled') setAlternative(found.value);
    });
    return () => request.abort();
  }, [artist.value?.title, sourceId, sources, title]);
  function play(index: number, shuffle = false) {
    if (!tracks.length) return;
    ctx.queue.replace(tracks, index, {shuffle, contextTitle: title});
    void ctx.playback.play().catch(report);
  }
  const bodyTitle = (text: string) => (
    <Text accessibilityRole="header" style={[styles.sectionTitle, {color: colors.text}]}>
      {text}
    </Text>
  );
  const loading = (error: string | undefined, retry: () => void) =>
    error ? (
      <View style={styles.status}>
        <Text accessibilityRole="alert" style={{color: colors.danger}}>
          {error}
        </Text>
        <TextButton text={locales.RETRY_ACCOUNT} onPress={retry} />
      </View>
    ) : (
      <ActivityIndicator style={styles.status} color={colors.accent} />
    );
  const releases = albums.value?.filter(({kind}) => kind === 'album' || !kind) ?? [];
  const singles = albums.value?.filter(({kind}) => kind === 'single') ?? [];
  const footer = (
    <>
      {[
        {title: '专辑', items: releases},
        {title: '单曲与 EP', items: singles},
      ]
        .filter(({items}) => items.length > 0)
        .map(({title, items}) => (
          <View key={title} style={styles.section}>
            {bodyTitle(title)}
            <ArtworkShelf>
              {items.map((item) => (
                <ShelfTile
                  key={item.id}
                  title={item.title}
                  subtitle={item.subtitle}
                  artwork={item.artwork}
                  onPress={() =>
                    ctx.rewindUi.navigate('AlbumPage', {
                      sourceId,
                      id: item.id,
                      title: item.title,
                      artwork: item.artwork,
                    })
                  }
                />
              ))}
            </ArtworkShelf>
          </View>
        ))}
      {adapter?.albums && !albums.value && loading(albums.error, albums.retry)}
      {!!videos.value?.length && (
        <View style={styles.section}>
          {bodyTitle('MV 视频')}
          <ArtworkShelf>
            {videos.value.map((item) => (
              <ShelfTile
                width={180}
                key={item.id}
                title={item.title}
                subtitle={item.subtitle}
                artwork={item.artwork}
                onPress={() => {
                  void pausePlayback();
                  ctx.ui.navigate(item.page.id, item.page.params);
                }}
              />
            ))}
          </ArtworkShelf>
        </View>
      )}
      {adapter?.videos && !videos.value && loading(videos.error, videos.retry)}
    </>
  );
  const overlayTint = colors.bar;
  const overlayIcon = colors.text;
  return (
    <View style={[styles.root, {backgroundColor: colors.page}]}>
      {source && adapter ? (
        <FlatList
          data={showAll ? tracks : tracks.slice(0, 5)}
          keyExtractor={(track, index) => trackKey(track.ref) + '/' + index}
          onScroll={({nativeEvent}) => {
            const next = nativeEvent.contentOffset.y > 180;
            if (next !== scrolled) setScrolled(next);
          }}
          scrollEventThrottle={32}
          ListHeaderComponent={
            <>
              <View style={{paddingTop: insets.top + 50, backgroundColor: artworkColors.top}} />
              <CollectionOverview
                portrait
                artwork={artwork}
                colors={artworkColors}
                title={title}
                subtitle={[source.name, artist.value?.subtitle || preview.subtitle]
                  .filter((part) => part && part !== title)
                  .join(' · ')}
              >
                {!!tracks.length && (
                  <CollectionTransport
                    play={() => play(0)}
                    shuffle={() => play(Math.floor(Math.random() * tracks.length), true)}
                  />
                )}
                {alternative && (
                  <Pressable
                    accessibilityRole="button"
                    style={styles.pill}
                    onPress={() => ctx.ui.navigate(alternative.page.id, alternative.page.params)}
                  >
                    <Text style={{color: colors.accent}}>在{alternative.title}查看</Text>
                  </Pressable>
                )}
              </CollectionOverview>
              {!!tracks.length && (
                <View style={styles.songHeader}>
                  {bodyTitle('热门歌曲')}
                  {tracks.length > 5 && (
                    <TextButton
                      text={showAll ? '收起' : '查看全部'}
                      onPress={() => setShowAll(!showAll)}
                    />
                  )}
                </View>
              )}
            </>
          }
          renderItem={({item, index}) => (
            <View style={styles.track}>
              <MediaRow
                title={item.title}
                artwork={item.artwork}
                subtitle={item.album}
                duration={item.durationMs ? time.parseTime(item.durationMs / 1000) : undefined}
                playing={playingTrack === trackKey(item.ref) ? playing : undefined}
                onPress={() => play(index)}
                onMorePress={() => showTrackDetails({song: fromTrack(item), index})}
              />
            </View>
          )}
          ListEmptyComponent={
            !artist.value ? (
              loading(artist.error, artist.retry)
            ) : (
              <Text style={styles.status}>暂无歌曲</Text>
            )
          }
          ListFooterComponent={footer}
        />
      ) : (
        <Text style={[styles.status, {paddingTop: insets.top + 64}]}>
          {locales.FAVORITE_SOURCE_DISABLED}
        </Text>
      )}
      <View
        pointerEvents="box-none"
        style={[
          styles.topBar,
          {paddingTop: insets.top + 6},
          scrolled && {
            backgroundColor: colors.glass,
            borderBottomWidth: 0.5,
            borderBottomColor: colors.hairline,
          },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="返回"
          hitSlop={4}
          onPress={goBack}
          style={[styles.topCircle, {backgroundColor: overlayTint}]}
        >
          <Icon name="arrow-left" size={22} color={overlayIcon} />
        </Pressable>
        <Text
          numberOfLines={1}
          style={[styles.topTitle, {color: colors.text, opacity: scrolled ? 1 : 0}]}
        >
          {title}
        </Text>
        {source && (
          <CollectionFavorite
            source={source}
            ctx={ctx}
            item={{kind: 'artist', sourceId, id, title, artwork}}
          />
        )}
        <View style={[styles.topCircle, {backgroundColor: overlayTint}]}>
          <OverflowMenu
            followed={false}
            iconColor={overlayIcon}
            onCopy={() => Clipboard.setString(title)}
            onOpenUrl={webUrl ? () => void Linking.openURL(webUrl).catch(report) : undefined}
            onShare={webUrl ? () => void Share.share({message: webUrl}).catch(report) : undefined}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1},
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 8,
    gap: 10,
  },
  topCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: {flex: 1, fontSize: 17, fontWeight: '600'},
  pill: {paddingHorizontal: 12, borderRadius: 999, minHeight: 48, justifyContent: 'center'},
  section: {paddingBottom: 12},
  sectionTitle: {fontSize: 21, fontWeight: '700', paddingHorizontal: 20, paddingVertical: 8},
  songHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingRight: 20,
  },
  track: {paddingHorizontal: 20},
  status: {alignItems: 'center', padding: 20, gap: 8},
});

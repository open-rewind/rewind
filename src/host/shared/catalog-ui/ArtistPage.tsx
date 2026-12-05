// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useEffect, useMemo, useRef, useState, useSyncExternalStore} from 'react';
import {ActivityIndicator, FlatList, Linking, Share, StyleSheet, View} from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import type {ArtistRoute, MusicSource, SourceCollectionFavorite} from '@openrewind/music';
import {getContext} from '../rewind-ui/runtime';
import {PageContainer, TextButton} from '../rewind-ui/components';
import MediaRow from '../rewind-ui/components/MediaRow';
import Text from '../rewind-ui/components/Text';
import OverflowMenu from '../rewind-ui/features/tracks/OverflowMenu';
import {SwipeTrackRow} from '../rewind-ui/features/tracks/SwipeTrackRow';
import {insertTracks, pausePlayback} from '../rewind-ui/player/commands';
import {showTrackDetails} from '../rewind-ui/modals/commands';
import {errorMessage} from '../rewind-ui/utils/types';
import type {ScreenProps} from '../rewind-ui/navigation/types';
import {emitter} from '../rewind-ui/events';
import {palette} from '../rewind-ui/theme/constants';
import locales from '../rewind-ui/locales';
import CollectionFavorite from '../../rewind-library/CollectionFavorite';
import SourceFilters from '../../rewind-library/SourceFilters';
import {fromTrack} from './services/cordisTracks';
import {isOnlineProvider} from './services/providers';
import UserProfileHeader from './UserProfileHeader';

const noEvents = () => () => {};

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

function usePlatformFavorite(route: ArtistRoute, favorite?: SourceCollectionFavorite) {
  const ctx = getContext();
  const {sourceId, id} = route;
  const account = useSyncExternalStore(
    (listener) => ctx.catalogAccounts.subscribe(listener),
    () => ctx.catalogAccounts.get(sourceId),
  );
  const userId = useSyncExternalStore(
    (listener) => account?.subscribe(listener) ?? noEvents(),
    () => account?.snapshot().loginProfile?.userId,
  );
  const [liked, setLiked] = useState<boolean | null>(null);
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [attempt, retry] = useState(0);
  const request = useRef<AbortController>(undefined);
  useEffect(() => {
    setLiked(null);
    setError(undefined);
    setSaving(false);
    if (!favorite || userId == null) return;
    const current = new AbortController();
    request.current = current;
    const {signal} = current;
    void favorite.has(id, signal).then(
      (value) => {
        if (!signal.aborted) setLiked(value);
      },
      (error: unknown) => {
        if (!signal.aborted) setError(errorMessage(error));
      },
    );
    return () => {
      current.abort();
      request.current = undefined;
    };
  }, [account, attempt, favorite, id, userId]);
  const change = async () => {
    const signal = request.current?.signal;
    if (!favorite || !signal || signal.aborted || liked === null || saving) return;
    setSaving(true);
    try {
      await favorite.set(id, !liked, signal);
      if (signal.aborted || account?.snapshot().loginProfile?.userId !== userId) return;
      setLiked(!liked);
      emitter.emit('ArtistCollectionChanged', sourceId);
    } catch (error) {
      if (!signal.aborted) ctx.rewindUi.reportError(error);
    } finally {
      if (!signal.aborted) setSaving(false);
    }
  };
  return {
    liked: liked === true,
    change: liked === null || saving ? undefined : change,
    error,
    retry: () => retry((value) => value + 1),
  };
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
  const favorite = usePlatformFavorite(preview, adapter?.favorite);
  const [section, setSection] = useState('songs');
  const [release, setRelease] = useState('');
  const current =
    section === 'albums' && adapter?.albums
      ? 'albums'
      : section === 'videos' && adapter?.videos
        ? 'videos'
        : 'songs';
  const state = current === 'albums' ? albums : current === 'videos' ? videos : artist;
  const title = artist.value?.title ?? preview.title;
  const artwork = artist.value?.artwork ?? preview.artwork;
  const webUrl = artist.value?.webUrl;
  const tracks = artist.value?.tracks;
  const songs = useMemo(() => tracks?.map(fromTrack), [tracks]);
  const tabs = [
    {id: 'songs', name: locales.ARTIST_SONGS},
    ...(adapter?.albums ? [{id: 'albums', name: '作品'}] : []),
    ...(adapter?.videos ? [{id: 'videos', name: locales.ARTIST_MV}] : []),
  ];
  const releases = albums.value?.filter((item) => !release || item.kind === release);
  const visible = current === 'albums' ? releases : current === 'videos' ? videos.value : tracks;
  type Row = NonNullable<typeof visible>[number];
  const report = ctx.rewindUi.reportError;
  return (
    <PageContainer
      title={locales.LIBRARY_ARTISTS}
      goBack={goBack}
      rightIcon={() => (
        <OverflowMenu
          followed={favorite.liked}
          onLike={favorite.change}
          favoriteSource={source?.name}
          onCopy={title ? () => Clipboard.setString(title) : undefined}
          onOpenUrl={webUrl ? () => void Linking.openURL(webUrl).catch(report) : undefined}
          onShare={webUrl ? () => void Share.share({message: webUrl}).catch(report) : undefined}
        />
      )}
    >
      {source && adapter ? (
        <FlatList<Row>
          key={current}
          data={visible}
          keyExtractor={(item, index) =>
            'ref' in item ? JSON.stringify([item.ref.sourceId, item.ref.trackId, index]) : item.id
          }
          ListHeaderComponent={
            <>
              <UserProfileHeader
                name={title}
                avatar={artwork}
                source={source.name}
                subtitle={artist.value?.subtitle || preview.subtitle}
              >
                {title && (
                  <CollectionFavorite
                    ctx={ctx}
                    item={{kind: 'artist', sourceId, id, title, artwork}}
                  />
                )}
                {favorite.error && <TextButton text="重试平台收藏状态" onPress={favorite.retry} />}
              </UserProfileHeader>
              {tabs.length > 1 && (
                <View style={styles.filters}>
                  <SourceFilters
                    sources={tabs}
                    selected={current}
                    includeAll={false}
                    onChange={setSection}
                  />
                </View>
              )}
              {current === 'albums' && albums.value?.some(({kind}) => kind) && (
                <View style={styles.filters}>
                  <SourceFilters
                    sources={[
                      {id: 'album', name: locales.ALBUM},
                      {id: 'single', name: '单曲与 EP'},
                    ]}
                    selected={release}
                    onChange={setRelease}
                  />
                </View>
              )}
            </>
          }
          renderItem={({item, index}) => {
            if ('ref' in item && tracks && songs) {
              const song = songs[index];
              const api = song.api!;
              const video =
                (typeof song.mv === 'object' ? song.mv?.vid : undefined) || song.mvid || song.vid;
              return (
                <SwipeTrackRow
                  api={api}
                  songItem={song}
                  song={item.title}
                  singer={item.artists.join(' / ')}
                  img={item.artwork}
                  album={item.album}
                  showMV={!!video && isOnlineProvider(api)}
                  onMV={() => {
                    if (!video || !isOnlineProvider(api)) return;
                    pausePlayback();
                    ctx.rewindUi.navigate('Video', {api, mvid: video});
                  }}
                  onPress={() => {
                    ctx.queue.replace(tracks, index);
                    void ctx.playback.play().catch(report);
                  }}
                  addToQueue={() => void insertTracks({tracks: [song], api})}
                  detail={() => showTrackDetails({song, api, index})}
                />
              );
            }
            if ('ref' in item) return null;
            const open =
              'page' in item
                ? () => {
                    pausePlayback();
                    ctx.ui.navigate(item.page.id, item.page.params);
                  }
                : () =>
                    ctx.rewindUi.navigate('AlbumPage', {
                      sourceId,
                      id: item.id,
                      title: item.title,
                      artwork: item.artwork,
                    });
            return (
              <View style={styles.media}>
                <MediaRow
                  title={item.title}
                  artwork={item.artwork}
                  subtitle={item.subtitle}
                  onPress={open}
                />
              </View>
            );
          }}
          ListEmptyComponent={
            state.error ? (
              <View style={styles.status}>
                <Text accessibilityRole="alert" selectable>
                  {state.error}
                </Text>
                <TextButton text={locales.RETRY_ACCOUNT} onPress={state.retry} />
              </View>
            ) : state.value === undefined ? (
              <ActivityIndicator style={styles.status} color={palette.accent} />
            ) : (
              <Text style={styles.status}>{locales.EMPTY_FEED}</Text>
            )
          }
        />
      ) : (
        <Text style={styles.status}>{locales.FAVORITE_SOURCE_DISABLED}</Text>
      )}
    </PageContainer>
  );
}

const styles = StyleSheet.create({
  filters: {paddingHorizontal: 20, paddingBottom: 8},
  media: {paddingHorizontal: 20},
  status: {alignItems: 'center', padding: 20, gap: 8},
});

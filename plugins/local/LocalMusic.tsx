import {
  themedStyles,
  useDisplayColors,
} from '../../src/host/shared/rewind-ui/theme/useDisplayColors';
import {useEffect, useMemo, useRef, useState, useSyncExternalStore} from 'react';
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  Pressable,
  Linking,
  AppState,
  StyleSheet,
  View,
} from 'react-native';
import {pinyin} from 'pinyin-pro';
import type {Track} from '@openrewind/music';
import {Icon, Input, PageContainer} from '../../src/host/shared/rewind-ui/components';
import MediaRow from '../../src/host/shared/rewind-ui/components/MediaRow';
import Text from '../../src/host/shared/rewind-ui/components/Text';
import icons from '../../src/host/shared/rewind-ui/theme/icons';
import locales from '../../src/host/shared/rewind-ui/locales';
import names from '../../src/host/shared/rewind-ui/events/names';
import {emitter} from '../../src/host/shared/rewind-ui/events';
import ActionMenu from '../../src/host/shared/rewind-ui/components/ActionMenu';
import ScopeChips from '../../src/host/shared/rewind-ui/components/ScopeChips';
import {CollectionTransport} from '../../src/host/shared/catalog-ui/CollectionHeader';
import time from '../../src/host/shared/rewind-ui/utils/timeFormatter';
import {toast} from '../../src/host/shared/rewind-ui/native/toast';
import {errorMessage} from '../../src/host/shared/rewind-ui/utils/types';
import {getContext} from '../../src/host/shared/rewind-ui/runtime';
import {fromTrack} from '../../src/host/shared/catalog-ui/services/cordisTracks';
import {showTrackActions, showTrackDetails} from '../../src/host/shared/rewind-ui/modals/commands';
import type {ScreenProps} from '../../src/host/shared/rewind-ui/navigation/types';
import {AudioPermissionError, manifest} from './index';

const orders = {
  default: locales.DEFAULT_ORDER,
  song: locales.SONG_ORDER,
  artist: locales.ARTIST_ORDER,
  album: locales.ALBUM_ORDER,
};
type Order = keyof typeof orders;
const kinds = [
  {id: 'songs', name: '歌曲'},
  {id: 'albums', name: '专辑'},
  {id: 'artists', name: '艺人'},
] as const;
type Kind = (typeof kinds)[number]['id'];
const groupId = (track: Track, kind: Kind) =>
  kind === 'artists' ? track.catalogTrack?.artists?.[0]?.id : track.catalogTrack?.albumId;
const normalize = (value: string) => value.toLocaleLowerCase().replace(/\s+/g, '');
const romanize = (value: string) => normalize(pinyin(value, {toneType: 'none'}));
const artistName = (track: Track) =>
  track.artists.filter((artist) => artist !== '<unknown>').join(' / ');

export default function LocalMusic({navigation}: ScreenProps<'LocalMusic'>) {
  const themeColors = useDisplayColors();
  const styles = resolveStyles(themeColors);

  const list = useRef<FlatList<Track>>(null);
  const [tracks, setTracks] = useState<Track[]>();
  const [error, setError] = useState<string | AudioPermissionError>();
  const [retry, setRetry] = useState(0);
  const [query, setQuery] = useState('');
  const [order, setOrder] = useState<Order>('default');
  const [kind, setKind] = useState<Kind>('songs');
  const ctx = getContext();
  const playback = ctx.get('playback');
  const playing = useSyncExternalStore(
    (notify) => playback?.subscribe(notify) ?? (() => {}),
    () => {
      const state = playback?.snapshot();
      return state?.status === 'playing' && state.entry?.track.ref.sourceId === manifest.id
        ? state.entry.track.ref.trackId
        : undefined;
    },
  );
  const permissionDenied = error instanceof AudioPermissionError;
  const blocked = permissionDenied && error.blocked;
  useEffect(() => {
    if (!blocked) return;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') setRetry((n) => n + 1);
    });
    return () => subscription.remove();
  }, [blocked]);

  useEffect(() => {
    const request = new AbortController();
    setError(undefined);
    const load = async () => {
      try {
        const source = getContext().sources.get(manifest.id);
        if (!source) throw new Error('本地音乐插件未启用');
        const result = await source.search('', {signal: request.signal});
        request.signal.throwIfAborted();
        setTracks([...result.tracks].reverse());
      } catch (reason) {
        if (!request.signal.aborted)
          setError(reason instanceof AudioPermissionError ? reason : errorMessage(reason));
      }
    };
    void load();
    const deletion = emitter.addListener(names.DeleteFromLocal, ({trackId}) =>
      setTracks((current) => current?.filter((track) => track.ref.trackId !== trackId)),
    );
    return () => {
      request.abort();
      deletion.remove();
    };
  }, [retry]);

  const indexed = useMemo(
    () =>
      (tracks ?? []).map((track) => {
        const raw = [track.title, artistName(track), track.album ?? ''];
        const [song, artist, album] = raw.map(romanize);
        return {track, raw: raw.map(normalize), song, artist, album};
      }),
    [tracks],
  );
  const ordered = useMemo(() => {
    if (order === 'default') return indexed;
    return [...indexed].sort((left, right) => left[order].localeCompare(right[order]));
  }, [indexed, order]);
  const visible = useMemo(() => {
    const term = normalize(query);
    return ordered
      .filter(({raw, song, artist, album}) =>
        [song, artist, album, ...raw].some((value) => value.includes(term)),
      )
      .map(({track}) => track);
  }, [ordered, query]);

  const rows = useMemo(() => {
    if (kind === 'songs') return visible;
    const groups = new Map<string, Track>();
    for (const track of visible) {
      const id = groupId(track, kind);
      if (id == null || !(kind === 'artists' ? artistName(track) : track.album)) continue;
      if (!groups.has(String(id))) groups.set(String(id), track);
    }
    return [...groups.values()];
  }, [kind, visible]);
  const play = async (index: number, shuffle = false) => {
    Keyboard.dismiss();
    try {
      const queue = ctx.get('queue');
      if (!queue || !playback) throw new Error('播放服务未启用');
      queue.replace(visible, index, {shuffle, contextTitle: '设备文件'});
      await playback.play();
    } catch (reason) {
      toast(errorMessage(reason));
    }
  };

  return (
    <PageContainer
      largeTitle
      title="设备文件"
      rightIcon={() => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="刷新设备文件"
          style={styles.clear}
          onPress={() => setRetry((n) => n + 1)}
        >
          <Icon name="refresh" size={21} color={themeColors.text} />
        </Pressable>
      )}
      goBack={navigation.goBack}
      onTop={() => list.current?.scrollToOffset({offset: 0})}
    >
      {error ? (
        <View style={styles.message}>
          <Text selectable style={styles.secondary}>
            {permissionDenied ? error.message : error}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              if (blocked) void Linking.openSettings().catch(ctx.rewindUi.reportError);
              else setRetry((n) => n + 1);
            }}
            style={styles.option}
          >
            <Text style={styles.action}>
              {blocked ? '打开系统设置' : permissionDenied ? '允许读取' : locales.RETRY_ACCOUNT}
            </Text>
          </Pressable>
        </View>
      ) : tracks === undefined ? (
        <ActivityIndicator
          style={styles.loading}
          color={themeColors.accent}
          accessibilityRole="progressbar"
        />
      ) : (
        <>
          {tracks.length > 0 && (
            <>
              <View style={styles.search}>
                <Icon name={icons.MAGNIFY} size={22} color={themeColors.secondaryText} />
                <Input
                  accessibilityLabel={locales.SEARCH}
                  placeholder={locales.SEARCH}
                  style={styles.input}
                  value={query}
                  onChangeText={setQuery}
                  returnKeyType="search"
                />
                {!!query && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={locales.CLEAR_LOCAL_SEARCH}
                    onPress={() => setQuery('')}
                    style={styles.clear}
                  >
                    <Icon name={icons.WINDOW_CLOSE} size={20} color={themeColors.secondaryText} />
                  </Pressable>
                )}
              </View>
              <View>
                <ScopeChips
                  items={kinds}
                  selected={kind}
                  onChange={(id) => {
                    setKind(id);
                    list.current?.scrollToOffset({offset: 0, animated: false});
                  }}
                  label="设备文件分类"
                />
              </View>
            </>
          )}
          <FlatList
            ref={list}
            data={rows}
            keyExtractor={(track) =>
              kind === 'songs' ? track.ref.trackId : kind + groupId(track, kind)
            }
            ListHeaderComponent={
              tracks.length ? (
                <View>
                  {kind === 'songs' && !!visible.length && (
                    <CollectionTransport
                      play={() => void play(0)}
                      shuffle={() => void play(Math.floor(Math.random() * visible.length), true)}
                    />
                  )}
                  <View style={styles.tools}>
                    <Text style={styles.secondary}>
                      {rows.length} {kind === 'songs' ? '首' : kind === 'albums' ? '张' : '位'}
                    </Text>
                    <ActionMenu
                      label="设备文件排序"
                      triggerStyle={{flexDirection: 'row', gap: 6}}
                      actions={(Object.keys(orders) as Order[]).map((key) => ({
                        title: orders[key],
                        icon: 'sort-variant',
                        selected: order === key,
                        run: () => setOrder(key),
                      }))}
                    >
                      <Icon name="sort-variant" size={17} color={themeColors.secondaryText} />
                      <Text style={styles.secondary}>{orders[order]}</Text>
                    </ActionMenu>
                  </View>
                </View>
              ) : undefined
            }
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.list}
            ListEmptyComponent={
              <Text style={styles.empty}>
                {tracks.length ? locales.NO_LOCAL_SEARCH_RESULTS : locales.NO_LOCAL_TRACKS}
              </Text>
            }
            renderItem={({item, index}) => {
              if (kind !== 'songs') {
                const artist = kind === 'artists';
                const title = artist ? artistName(item) : item.album!;
                const params = {
                  sourceId: manifest.id,
                  id: String(groupId(item, kind)),
                  title,
                  artwork: artist ? undefined : item.artwork,
                };
                return (
                  <MediaRow
                    title={title}
                    round={artist}
                    artwork={params.artwork}
                    subtitle={artist ? undefined : artistName(item)}
                    onPress={() =>
                      artist
                        ? ctx.rewindUi.navigate('ArtistPage', params)
                        : ctx.rewindUi.navigate('AlbumPage', params)
                    }
                  />
                );
              }
              const song = fromTrack(item);
              return (
                <MediaRow
                  title={item.title}
                  playing={playing === item.ref.trackId ? true : undefined}
                  duration={item.durationMs ? time.parseTime(item.durationMs / 1000) : undefined}
                  subtitle={[artistName(item), item.album].filter(Boolean).join(' · ')}
                  artwork={item.artwork}
                  onPress={() => void play(index)}
                  onLongPress={() => showTrackActions({item: song})}
                  onMorePress={() => showTrackDetails({song, api: 'local'})}
                  moreLabel={`${item.title} · ${locales.MORE_ACTIONS}`}
                />
              );
            }}
          />
        </>
      )}
    </PageContainer>
  );
}

const resolveStyles = themedStyles((themeColors) =>
  StyleSheet.create({
    search: {
      marginHorizontal: 20,
      marginBottom: 8,
      paddingLeft: 14,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: themeColors.bar,
      borderRadius: 14,
    },
    input: {flex: 1, minHeight: 48, fontSize: 16},
    clear: {width: 48, height: 48, alignItems: 'center', justifyContent: 'center'},
    option: {minHeight: 48, justifyContent: 'center'},
    tools: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'},
    list: {paddingHorizontal: 20, paddingBottom: 20},
    loading: {paddingTop: 28},
    empty: {color: themeColors.secondaryText, textAlign: 'center', paddingVertical: 28},
    message: {padding: 20, alignItems: 'center', gap: 12},
    secondary: {color: themeColors.secondaryText, textAlign: 'center'},
    action: {color: themeColors.accent, padding: 8},
  }),
);

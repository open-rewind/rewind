import {
  themedStyles,
  useDisplayColors,
} from '../../src/host/shared/rewind-ui/theme/useDisplayColors';
import {useEffect, useMemo, useRef, useState} from 'react';
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  Pressable,
  ScrollView,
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
import {shuffle} from '../../src/host/shared/rewind-ui/utils';
import {toast} from '../../src/host/shared/rewind-ui/native/toast';
import {errorMessage} from '../../src/host/shared/rewind-ui/utils/types';
import {getContext} from '../../src/host/shared/rewind-ui/runtime';
import {fromTrack} from '../../src/host/shared/catalog-ui/services/cordisTracks';
import {showTrackActions, showTrackDetails} from '../../src/host/shared/rewind-ui/modals/commands';
import type {ScreenProps} from '../../src/host/shared/rewind-ui/navigation/types';
import {manifest} from './index';

const orders = {
  default: locales.DEFAULT_ORDER,
  song: locales.SONG_ORDER,
  artist: locales.ARTIST_ORDER,
  album: locales.ALBUM_ORDER,
  random: locales.RANDOM_ORDER,
};
type Order = keyof typeof orders;
const normalize = (value: string) => value.toLocaleLowerCase().replace(/\s+/g, '');
const romanize = (value: string) => normalize(pinyin(value, {toneType: 'none'}));
const artistName = (track: Track) =>
  track.artists.filter((artist) => artist !== '<unknown>').join(' / ');

export default function LocalMusic({navigation}: ScreenProps<'LocalMusic'>) {
  const themeColors = useDisplayColors();
  const styles = resolveStyles(themeColors);

  const list = useRef<FlatList<Track>>(null);
  const [tracks, setTracks] = useState<Track[]>();
  const [error, setError] = useState<string>();
  const [retry, setRetry] = useState(0);
  const [query, setQuery] = useState('');
  const [order, setOrder] = useState<Order>('default');
  const [shuffleVersion, setShuffleVersion] = useState(0);

  useEffect(() => {
    const request = new AbortController();
    setError(undefined);
    const load = async () => {
      try {
        const source = getContext().sources.get(manifest.id);
        if (!source) throw new Error('本地音乐插件未启用');
        const result = await source.search('', {signal: request.signal});
        request.signal.throwIfAborted();
        setTracks(
          result.tracks
            .filter(
              (track) =>
                !track.catalogTrack?.path?.includes('record') && (track.durationMs ?? 0) > 30000,
            )
            .reverse(),
        );
      } catch (reason) {
        if (!request.signal.aborted) setError(errorMessage(reason));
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
    if (order === 'random') return shuffle(indexed);
    return [...indexed].sort((left, right) => left[order].localeCompare(right[order]));
  }, [indexed, order, shuffleVersion]);
  const visible = useMemo(() => {
    const term = normalize(query);
    return ordered
      .filter(({raw, song, artist, album}) =>
        [song, artist, album, ...raw].some((value) => value.includes(term)),
      )
      .map(({track}) => track);
  }, [ordered, query]);

  const play = async (index: number) => {
    Keyboard.dismiss();
    try {
      const ctx = getContext();
      const queue = ctx.get('queue');
      const playback = ctx.get('playback');
      if (!queue || !playback) throw new Error('播放服务未启用');
      queue.replace(visible, index);
      await playback.play();
    } catch (reason) {
      toast(errorMessage(reason));
    }
  };

  return (
    <PageContainer
      largeTitle
      title={locales.LOCAL_MUSIC}
      goBack={navigation.goBack}
      onTop={() => list.current?.scrollToOffset({offset: 0})}
    >
      {error ? (
        <View style={styles.message}>
          <Text selectable style={styles.secondary}>
            {error}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => setRetry((value) => value + 1)}
            style={styles.chip}
          >
            <Text style={styles.action}>{locales.RETRY_ACCOUNT}</Text>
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
                <ScrollView
                  horizontal
                  keyboardShouldPersistTaps="handled"
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.orders}
                >
                  {(Object.keys(orders) as Order[]).map((key) => (
                    <Pressable
                      key={key}
                      accessibilityRole="radio"
                      accessibilityState={{checked: order === key}}
                      onPress={() => {
                        setOrder(key);
                        if (key === 'random') setShuffleVersion((value) => value + 1);
                        list.current?.scrollToOffset({offset: 0, animated: false});
                      }}
                      style={styles.option}
                    >
                      <Text style={[styles.chip, order === key && styles.selected]}>
                        {orders[key]}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            </>
          )}
          <FlatList
            ref={list}
            data={visible}
            keyExtractor={({ref}) => ref.trackId}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.list}
            ListEmptyComponent={
              <Text style={styles.empty}>
                {tracks.length ? locales.NO_LOCAL_SEARCH_RESULTS : locales.NO_LOCAL_TRACKS}
              </Text>
            }
            renderItem={({item, index}) => {
              const song = fromTrack(item);
              return (
                <MediaRow
                  title={item.title}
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
      paddingLeft: 14,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: themeColors.bar,
      borderRadius: 14,
    },
    input: {flex: 1, minHeight: 48, fontSize: 16},
    clear: {width: 48, height: 48, alignItems: 'center', justifyContent: 'center'},
    orders: {paddingHorizontal: 20, paddingVertical: 4, gap: 6},
    option: {minHeight: 48, justifyContent: 'center'},
    chip: {
      color: themeColors.secondaryText,
      backgroundColor: themeColors.bar,
      overflow: 'hidden',
      borderRadius: 20,
      fontSize: 13,
      fontWeight: '600',
      paddingVertical: 6,
      paddingHorizontal: 10,
    },
    selected: {color: themeColors.onAccent, backgroundColor: themeColors.accent},
    list: {paddingHorizontal: 20, paddingBottom: 20},
    loading: {paddingTop: 28},
    empty: {color: themeColors.secondaryText, textAlign: 'center', paddingVertical: 28},
    message: {padding: 20, alignItems: 'center', gap: 12},
    secondary: {color: themeColors.secondaryText, textAlign: 'center'},
    action: {color: themeColors.accent, padding: 8},
  }),
);

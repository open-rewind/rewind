import React from 'react';
import {ActivityIndicator, FlatList, Pressable, StyleSheet, View} from 'react-native';
import MediaRow from '../shared/rewind-ui/components/MediaRow';
import Artwork from '../shared/rewind-ui/components/Artwork';
import Text from '../shared/rewind-ui/components/Text';
import {sourceIds} from '../shared/catalog-ui/services/cordisTracks';
import {officialCatalog} from '../shared/catalog-ui/services/officialCatalog';
import {getContext} from '../shared/rewind-ui/runtime';
import {emitter} from '../shared/rewind-ui/events';
import names from '../shared/rewind-ui/events/names';
import {palette} from '../shared/rewind-ui/theme/constants';
import {errorMessage} from '../shared/rewind-ui/utils/types';
import locales from '../shared/rewind-ui/locales';
import ArtworkShelf, {ShelfHeading, ShelfTile} from './ArtworkShelf';
import type {Subscription} from '../shared/rewind-ui/events/Emitter';
import type {OnlineProvider} from '../shared/catalog-ui/services/providers';
import type {SearchEntity} from '../shared/catalog-ui/services/searchEntities';
import type {Artist} from '../shared/catalog-ui/services/track';

export type SubscriptionKind = 'artist' | 'album';
interface SubscriptionItem extends SearchEntity {
  artists?: Artist[];
  singername?: string;
  singermid?: string;
  singer_mid?: string;
  songnum?: number;
}

interface Favorite {
  key: string;
  title: string;
  detail?: string;
  artwork?: string;
  item: SearchEntity;
}

interface Props {
  api: OnlineProvider;
  sourceName: string;
  kind: SubscriptionKind;
  query: string;
  columns?: number;
  onOpen(item: SearchEntity): void;
  onAccount(): void;
  openShelf?(): void;
}

interface State {
  items: Favorite[];
  loading: boolean;
  hasMore: boolean;
  signedOut: boolean;
  error?: string;
}

const PAGE_SIZE = 30;
const initialState = {items: [], loading: true, hasMore: false, signedOut: false, error: undefined};

function favorite(item: SubscriptionItem, kind: SubscriptionKind, api: OnlineProvider): Favorite {
  const artist = kind === 'artist';
  const count = artist ? (item.albumSize ?? item.albumNum) : (item.size ?? item.songnum);
  const singer = artist ? undefined : (item.artists?.[0]?.name ?? item.singername);
  const detail = [
    singer,
    count == null ? undefined : `${count} ${artist ? locales.ALBUM_COUNT : locales.SONG_COUNT}`,
  ]
    .filter(Boolean)
    .join(' · ');
  if (api === 'netEase') {
    if (item.id == null || !item.name) throw new Error('网易云音乐收藏缺少名称或标识');
    const image = artist ? item.img1v1Url : item.picUrl;
    return {
      key: String(item.id),
      title: item.name,
      detail,
      artwork: image ? `${image}?param=200y200` : undefined,
      item,
    };
  }
  const mid = artist
    ? item.singerMID || item.mid || item.singermid || item.singer_mid
    : item.albumMID || item.mid || item.albummid;
  const title = artist
    ? item.singerName || item.name || item.singername
    : item.albumName || item.name || item.albumname;
  if (!mid || !title) throw new Error('QQ 音乐收藏缺少名称或标识');
  const cover = artist ? 'T001R150x150M000' : 'T002R150x150M000';
  return {
    key: mid,
    title,
    detail,
    artwork:
      (artist ? (item.singerPic ?? item.pic) : (item.albumPic ?? item.pic)) ||
      `https://y.gtimg.cn/music/photo_new/${cover}${mid}.jpg`,
    item: {...item, mid, name: title},
  };
}

export default class Subscriptions extends React.PureComponent<Props, State> {
  state: State = initialState;
  list = React.createRef<FlatList<Favorite>>();
  subscriptions: Subscription[] = [];
  request?: AbortController;
  offset = 0;
  pending = false;

  componentDidMount() {
    this.subscriptions = [
      emitter.addListener(names.UserLogined, (api) => {
        if (api === this.props.api) this.load();
      }),
      emitter.addListener(names.AlbumCollectionChanged, (api) => {
        if (api === this.props.api && this.props.kind === 'album') this.load();
      }),
    ];
    this.load();
  }

  componentWillUnmount() {
    this.request?.abort();
    for (const subscription of this.subscriptions) subscription.remove();
  }

  onTop = () => this.list.current?.scrollToOffset({offset: 0});

  load = () => {
    this.request?.abort();
    const request = (this.request = new AbortController());
    this.offset = 0;
    this.pending = false;
    this.setState(initialState, () => void this.fetchPage(request));
  };

  fetchPage = async (request = this.request) => {
    if (!request || request.signal.aborted || this.pending) return;
    this.pending = true;
    this.setState({loading: true, error: undefined});
    const {api, kind, sourceName} = this.props;
    const {signal} = request;
    try {
      const catalog = officialCatalog(getContext().sources.get(sourceIds[api]));
      const page = {offset: this.offset, limit: this.props.openShelf ? 8 : PAGE_SIZE};
      let items: SubscriptionItem[];
      let hasMore: boolean;
      if (api === 'netEase' && catalog?.kind === 'netease') {
        const client = catalog.api.withSignal(signal);
        const result = await (kind === 'artist'
          ? client.sublist_artist(page)
          : client.sublist_album(page));
        signal.throwIfAborted();
        if (result.code === 301) {
          this.setState({signedOut: true});
          return;
        }
        if (result.code !== 200 || !result.data) throw new Error(result.message || locales.ERROR);
        items = result.data;
        hasMore = result.hasMore ?? items.length === PAGE_SIZE;
      } else if (api === 'qqMusic' && catalog?.kind === 'qqmusic') {
        const client = catalog.api.withSignal(signal);
        const session = await client.getSession();
        signal.throwIfAborted();
        if (!session.musicKey || !session.musicId) {
          this.setState({signedOut: true});
          return;
        }
        if (kind === 'artist') {
          const result = await client.user_subed_artist(page);
          items = result.items;
          hasMore = result.hasMore;
        } else {
          const result = await client.user_subed_album({
            ...page,
            userId: session.musicId,
            cookies: session.cookies,
          });
          if (!result) throw new Error(locales.ERROR);
          items = result;
          hasMore = items.length === PAGE_SIZE;
        }
      } else {
        throw new Error(`${sourceName} · ${locales.FAVORITE_SOURCE_DISABLED}`);
      }
      signal.throwIfAborted();
      const seen = new Set(this.state.items.map(({key}) => key));
      const additional = items
        .map((item) => favorite(item, kind, api))
        .filter(({key}) => {
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
      this.offset += items.length;
      this.setState(({items}) => ({
        items: [...items, ...additional],
        hasMore: hasMore && additional.length > 0,
      }));
    } catch (reason) {
      if (!signal.aborted) this.setState({error: errorMessage(reason)});
    } finally {
      if (!signal.aborted) {
        this.pending = false;
        this.setState({loading: false});
      }
    }
  };

  render() {
    const {items, error, loading, signedOut, hasMore} = this.state;
    const {kind, query, sourceName, onOpen, onAccount, openShelf, columns = 1} = this.props;
    if (openShelf) {
      if (!items.length) return null;
      return (
        <View>
          <ShelfHeading title={locales.FAVORITE_ALBUMS} onPress={openShelf} />
          <ArtworkShelf>
            {items.map(({key, title, detail, artwork, item}) => (
              <ShelfTile
                key={key}
                title={title}
                subtitle={detail}
                artwork={artwork}
                onPress={() => onOpen(item)}
              />
            ))}
          </ArtworkShelf>
        </View>
      );
    }
    const term = query.trim().toLocaleLowerCase();
    const visible = term
      ? items.filter(({title, detail}) =>
          [title, detail].some((text) => text?.toLocaleLowerCase().includes(term)),
        )
      : items;

    return (
      <FlatList
        key={columns}
        ref={this.list}
        data={visible}
        numColumns={columns}
        keyExtractor={({key}) => key}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.list, columns > 1 && styles.grid]}
        refreshing={loading && !items.length}
        onRefresh={this.load}
        onEndReachedThreshold={0.3}
        onEndReached={() => {
          if (hasMore && !error && !term) void this.fetchPage();
        }}
        ListEmptyComponent={
          !loading && !error && !signedOut ? (
            <Text style={styles.message}>
              {term
                ? locales.NO_FAVORITE_RESULTS
                : kind === 'artist'
                  ? locales.NO_FAVORITE_ARTISTS
                  : locales.NO_FAVORITE_ALBUMS}
            </Text>
          ) : undefined
        }
        ListFooterComponent={
          <View style={styles.footer}>
            {loading && !!items.length ? (
              <ActivityIndicator color={palette.accent} accessibilityRole="progressbar" />
            ) : signedOut ? (
              <>
                <Text style={styles.message}>{locales.SIGNED_OUT}</Text>
                <ListAction label={locales.MANAGE_ACCOUNTS} onPress={onAccount} />
              </>
            ) : error ? (
              <>
                <Text selectable accessibilityRole="alert" style={styles.message}>
                  {error}
                </Text>
                <ListAction label={locales.RETRY_ACCOUNT} onPress={() => void this.fetchPage()} />
              </>
            ) : hasMore && term ? (
              <ListAction
                label={locales.LOAD_MORE_FAVORITES}
                onPress={() => void this.fetchPage()}
              />
            ) : null}
          </View>
        }
        renderItem={({item}) =>
          columns > 1 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={[item.title, item.detail, sourceName].filter(Boolean).join('，')}
              onPress={() => onOpen(item.item)}
              style={({pressed}) => [
                styles.tile,
                {width: `${100 / columns}%`},
                pressed && styles.pressed,
              ]}
            >
              <Artwork uri={item.artwork} style={styles.cover} iconSize={32} />
              <Text numberOfLines={1} style={styles.title}>
                {item.title}
              </Text>
              <Text numberOfLines={1} style={styles.detail}>
                {item.detail || sourceName}
              </Text>
            </Pressable>
          ) : (
            <MediaRow
              title={item.title}
              subtitle={item.detail ? `${sourceName} · ${item.detail}` : sourceName}
              artwork={item.artwork}
              round={kind === 'artist'}
              onPress={() => onOpen(item.item)}
            />
          )
        }
      />
    );
  }
}

function ListAction({label, onPress}: {label: string; onPress(): void}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.action}>
      <Text style={styles.actionText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  list: {paddingHorizontal: 20, paddingTop: 6, paddingBottom: 20},
  grid: {paddingHorizontal: 14, paddingTop: 14},
  tile: {paddingHorizontal: 6, paddingBottom: 16},
  cover: {aspectRatio: 1, width: '100%', borderRadius: 10, marginBottom: 8},
  title: {color: palette.text, fontSize: 15, fontWeight: '600'},
  detail: {color: palette.secondaryText, fontSize: 12, marginTop: 3},
  pressed: {opacity: 0.75},
  footer: {alignItems: 'center', paddingVertical: 14, gap: 4},
  message: {color: palette.secondaryText, textAlign: 'center', paddingVertical: 16},
  action: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 16,
    backgroundColor: palette.surface,
    borderRadius: 12,
  },
  actionText: {color: palette.accent, fontWeight: '600'},
});

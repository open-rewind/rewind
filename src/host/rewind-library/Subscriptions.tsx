import React from 'react';
import {ActivityIndicator, FlatList, Pressable, StyleSheet, View} from 'react-native';
import MediaRow from '../shared/rewind-ui/components/MediaRow';
import Artwork from '../shared/rewind-ui/components/Artwork';
import Text from '../shared/rewind-ui/components/Text';
import type {CollectionKind, SavedCollection, SavedCollections} from '@openrewind/music';
import {emitter} from '../shared/rewind-ui/events';
import names from '../shared/rewind-ui/events/names';
import {palette} from '../shared/rewind-ui/theme/constants';
import {errorMessage} from '../shared/rewind-ui/utils/types';
import locales from '../shared/rewind-ui/locales';
import type {Subscription} from '../shared/rewind-ui/events/Emitter';

interface Favorite extends SavedCollection {
  detail?: string;
}

interface Props {
  sourceId: string;
  sourceName: string;
  signedIn: boolean;
  read: SavedCollections;
  kind: CollectionKind;
  query: string;
  columns?: number;
  onOpen(item: SavedCollection): void;
  onAccount(): void;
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

export default class Subscriptions extends React.PureComponent<Props, State> {
  state: State = initialState;
  list = React.createRef<FlatList<Favorite>>();
  subscriptions: Subscription[] = [];
  request?: AbortController;
  offset = 0;
  pending = false;

  componentDidMount() {
    this.subscriptions = [
      emitter.addListener('ArtistCollectionChanged', (sourceId) => {
        if (sourceId === this.props.sourceId && this.props.kind === 'artist') this.load();
      }),
      emitter.addListener(names.AlbumCollectionChanged, (sourceId) => {
        if (sourceId === this.props.sourceId && this.props.kind === 'album') this.load();
      }),
    ];
    this.load();
  }

  componentWillUnmount() {
    this.request?.abort();
    for (const subscription of this.subscriptions) subscription.remove();
  }

  componentDidUpdate(previous: Props) {
    if (previous.read !== this.props.read) this.load();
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
    if (!this.props.signedIn) {
      this.setState({signedOut: true, loading: false, hasMore: false});
      return;
    }
    this.pending = true;
    this.setState({loading: true, error: undefined});
    const {read, kind} = this.props;
    const {signal} = request;
    try {
      const page = await read(kind, {offset: this.offset, limit: PAGE_SIZE, signal});
      signal.throwIfAborted();
      if (page.signedOut) {
        this.setState({signedOut: true});
        return;
      }
      const seen = new Set(this.state.items.map(({id}) => id));
      const additional: Favorite[] = [];
      for (const item of page.items) {
        if (seen.has(item.id)) continue;
        seen.add(item.id);
        const count =
          item.count == null
            ? undefined
            : item.count + ' ' + (kind === 'artist' ? locales.ALBUM_COUNT : locales.SONG_COUNT);
        additional.push({...item, detail: [item.byline, count].filter(Boolean).join(' · ')});
      }
      const hasMore = page.next !== undefined && page.next > this.offset;
      if (hasMore) this.offset = page.next!;
      this.setState(({items}) => ({
        items: [...items, ...additional],
        hasMore,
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
    const {kind, query, sourceName, onOpen, onAccount, columns = 1} = this.props;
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
        keyExtractor={({id}) => id}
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
              onPress={() => onOpen(item)}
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
              onPress={() => onOpen(item)}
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

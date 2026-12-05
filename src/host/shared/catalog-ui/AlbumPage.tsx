import {playTracks, insertTracks} from '../rewind-ui/player/commands';
import {showTrackDetails} from '../rewind-ui/modals/commands';
import {SwipeTrackRow} from '../rewind-ui/features/tracks/SwipeTrackRow';
import type {ScreenProps, Navigation} from '../rewind-ui/navigation/types';
import type {TrackFields} from './services/track';
import {isOnlineProvider, type Provider} from './services/providers';
import type {ArtistRoute, MusicSource} from '@openrewind/music';
import {CollectionOverview, CollectionSurface, type CollectionArtwork} from './CollectionHeader';
import {errorMessage} from '../rewind-ui/utils/types';
import {toast} from '../rewind-ui/native/toast';
import Clipboard from '@react-native-clipboard/clipboard';
import Text from '../rewind-ui/components/Text';
import * as React from 'react';
import * as ReactNative from 'react-native';
import * as components from '../rewind-ui/components/index';
import OverflowMenu from '../rewind-ui/features/tracks/OverflowMenu';
import {palette} from '../rewind-ui/theme/constants';
import locales from '../rewind-ui/locales/index';
import * as utils from '../rewind-ui/utils/index';
import queue from '../rewind-ui/player/videoActions';
import AlbumCredits from './album/AlbumCredits';
import AlbumDownload from './album/AlbumDownload';
import CollectionFavorite from '../../rewind-library/CollectionFavorite';
import {emitter} from '../rewind-ui/events';
import names from '../rewind-ui/events/names';
import {getContext} from '../rewind-ui/runtime';
import {fromTrack} from './services/cordisTracks';
import {getAlias, getSinger} from './services/trackFields';

interface State {
  albumImg: string;
  data: TrackFields[];
  loaded: boolean;
  error?: string;
  followed: boolean | null;
  title?: string;
  artist?: string;
  artistPage?: ArtistRoute;
  publishTime?: string | null;
  company?: string | null;
  description?: string | null;
  duration?: number;
  webUrl?: string;
}
type Props = Pick<ScreenProps<'AlbumPage'>, 'route'> & {navigation: Navigation};

export function AlbumScreen(props: Props) {
  const {sources} = getContext();
  const {sourceId, id} = props.route.params;
  const source = React.useSyncExternalStore(
    (notify) => {
      const stop = sources.subscribe(notify);
      return () => void stop();
    },
    () => sources.get(sourceId),
  );
  return <AlbumPage key={JSON.stringify([sourceId, id])} {...props} source={source} />;
}

class AlbumPage extends React.PureComponent<Props & {source?: MusicSource}, State> {
  private readonly list = React.createRef<ReactNative.FlatList<TrackFields>>();
  private readonly requests = new AbortController();
  private reading?: AbortController;
  private mounted = false;
  private savingFavorite = false;

  getAlbum = async () => {
    const {id, title, artwork} = this.props.route.params;
    this.reading?.abort();
    const request = new AbortController();
    this.reading = request;
    this.setState({
      title,
      albumImg: artwork ?? '',
      data: [],
      duration: 0,
      error: undefined,
      loaded: false,
      followed: null,
      webUrl: undefined,
      artist: undefined,
      artistPage: undefined,
    });
    try {
      const adapter = this.props.source?.albumDetails;
      if (!adapter) throw new Error('当前音源未提供专辑详情');
      const album = await adapter.read(id, request.signal);
      if (request.signal.aborted) return;
      this.setState({
        data: album.tracks.map(fromTrack),
        duration: album.tracks.reduce((sum, track) => sum + (track.durationMs ?? 0), 0) / 1000,
        title: album.title || title,
        artist: album.artist ?? undefined,
        artistPage: album.artistPage,
        albumImg: album.artwork ?? artwork ?? '',
        webUrl: album.webUrl,
        publishTime:
          typeof album.published === 'number'
            ? utils.timeFormatter.localeString(album.published)
            : album.published,
        company: album.company,
        description: album.description,
        loaded: true,
      });
      if (adapter.favorite) {
        void adapter.favorite.has(id, request.signal).then(
          (followed) => {
            if (!request.signal.aborted) this.setState({followed});
          },
          (error: unknown) => {
            if (!request.signal.aborted) toast(errorMessage(error));
          },
        );
      }
    } catch (error) {
      if (!request.signal.aborted) this.setState({error: errorMessage(error)});
    }
  };
  goBack = () => {
    this.props.navigation.goBack();
  };
  get api(): Provider {
    return this.state.data[0]?.api ?? this.props.route.params.sourceId;
  }
  onPlayAll = () => {
    const {data} = this.state;
    const api = this.api;
    if (data.length) return playTracks({song: data[0], tracks: data, index: 0, api, mode: 'list'});
  };
  addToPlaylist = () => {
    const {data} = this.state;
    if (data.length) return insertTracks({tracks: data, api: this.api});
  };
  onWebview = () => {
    const {webUrl} = this.state;
    if (webUrl) this.props.navigation.navigate('WebViewPage', {url: webUrl});
  };
  onCopy = () => {
    const title = this.state.title;
    Clipboard.setString(title!);
    toast(`${locales.COPIED} ${title}`);
  };
  onOpenUrl = () => {
    const {webUrl} = this.state;
    if (webUrl)
      void ReactNative.Linking.openURL(webUrl).catch((error) => toast(errorMessage(error)));
  };
  onShare = () => {
    const {webUrl} = this.state;
    if (webUrl)
      void ReactNative.Share.share({message: webUrl}).catch((error) => toast(errorMessage(error)));
  };
  onLikeAlbumImpl = async () => {
    const {followed} = this.state;
    const {id, sourceId} = this.props.route.params;
    const source = this.props.source;
    if (followed === null || this.savingFavorite) return;
    const favorite = source?.albumDetails?.favorite;
    if (!favorite) return;
    this.savingFavorite = true;
    try {
      await favorite.set(id, !followed, this.requests.signal);
      if (this.mounted && this.props.source === source) this.setState({followed: !followed});
      emitter.emit(names.AlbumCollectionChanged, sourceId);
    } catch (error) {
      if (this.mounted) toast(errorMessage(error));
    } finally {
      this.savingFavorite = false;
    }
  };
  onLikeAlbum = () => {
    if (this.state.followed) {
      ReactNative.Alert.alert('', '取消收藏？', [
        {
          text: locales.CANCEL,
          onPress: function () {
            return null;
          },
          style: 'cancel',
        },
        {
          text: locales.CONFIRM,
          onPress: () => {
            this.onLikeAlbumImpl();
          },
        },
      ]);
    } else {
      this.onLikeAlbumImpl();
    }
  };
  onTop = () => {
    this.list.current?.scrollToOffset({offset: 0});
  };
  _renderItem = ({item, index}: {item: TrackFields; index: number}) => {
    const {data} = this.state;
    const api = item.api ?? this.api;
    const video = (typeof item.mv === 'object' ? item.mv.vid : item.mv) || item.mvid || item.vid;
    return (
      <SwipeTrackRow
        api={api}
        index={index}
        song={item.name}
        album={utils.timeFormatter.parseTime((item.dt ?? 0) / 1000)}
        singer={getSinger(item)}
        onPress={function () {
          return playTracks({song: item, tracks: data, index, api, mode: 'list'});
        }}
        addToQueue={function () {
          return insertTracks({tracks: [item], api});
        }}
        detail={function () {
          return showTrackDetails({song: item, index, api});
        }}
        alias={item.transNames?.[0] ?? getAlias(item)}
        showMV={!!video && isOnlineProvider(api)}
        onMV={() => video && isOnlineProvider(api) && queue.playMV(video, api)}
        songItem={item}
      />
    );
  };
  state: State = {
    albumImg: this.props.route.params.artwork ?? '',
    data: [],
    loaded: false,
    followed: null,
    title: this.props.route.params.title,
    publishTime: null,
    company: null,
    description: null,
    duration: 0,
  };
  componentDidMount() {
    this.mounted = true;
    void this.getAlbum();
  }
  componentDidUpdate(previous: Props & {source?: MusicSource}) {
    if (previous.source !== this.props.source) void this.getAlbum();
  }
  componentWillUnmount() {
    this.mounted = false;
    this.reading?.abort();
    this.requests.abort();
  }
  renderHeader = (colors: CollectionArtwork) => {
    const {data, albumImg, title, artist, artistPage, loaded, error, duration} = this.state;
    const api = this.api;
    const {sourceId, id} = this.props.route.params;
    const subtitle = [
      this.props.source?.name,
      loaded && `${data.length} ${locales.SONG_COUNT}`,
      !!duration && utils.timeFormatter.parseTime(duration),
    ]
      .filter(Boolean)
      .join(' · ');
    return (
      <CollectionOverview
        colors={colors}
        artwork={albumImg}
        title={title}
        byline={
          artistPage && artist ? (
            <ReactNative.Pressable
              accessibilityRole="button"
              onPress={() => this.props.navigation.navigate('ArtistPage', artistPage)}
              style={E.byline}
            >
              <Text>{artist}</Text>
              <components.Icon name="chevron-right" size={16} color={palette.secondaryText} />
            </ReactNative.Pressable>
          ) : (
            artist
          )
        }
        subtitle={subtitle}
      >
        {loaded && (
          <ReactNative.View style={E.actions}>
            {title && (
              <CollectionFavorite
                ctx={getContext()}
                item={{kind: 'album', sourceId, id, title, artwork: albumImg, byline: artist}}
              />
            )}
            {data.length > 0 && (
              <>
                <ReactNative.Pressable
                  accessibilityRole="button"
                  accessibilityLabel="随机播放专辑"
                  onPress={() => {
                    const index = Math.floor(Math.random() * data.length);
                    void playTracks({song: data[index], tracks: data, index, api, mode: 'random'});
                  }}
                  style={({pressed}) => [
                    E.secondary,
                    {backgroundColor: colors.controls.bar},
                    pressed && E.pressed,
                  ]}
                >
                  <components.Icon name="shuffle" size={22} color={palette.text} />
                </ReactNative.Pressable>
                <ReactNative.Pressable
                  accessibilityRole="button"
                  accessibilityLabel={locales.PLAY_ALBUM}
                  onPress={this.onPlayAll}
                  style={({pressed}) => [
                    E.play,
                    {backgroundColor: colors.controls.accent},
                    pressed && E.pressed,
                  ]}
                >
                  <components.Icon name="play" size={22} color={palette.onAccent} />
                </ReactNative.Pressable>
                <AlbumDownload items={data} sourceId={sourceId} id={id} />
              </>
            )}
          </ReactNative.View>
        )}
        {error ? (
          <ReactNative.View style={E.status}>
            <Text accessibilityRole="alert" selectable style={E.subtitle}>
              {error}
            </Text>
            <components.TextButton text={locales.RETRY_ACCOUNT} onPress={this.getAlbum} />
          </ReactNative.View>
        ) : !loaded ? (
          <ReactNative.ActivityIndicator
            accessibilityRole="progressbar"
            color={colors.controls.accent}
          />
        ) : data.length === 0 ? (
          <Text style={E.subtitle}>{locales.ALBUM_EMPTY}</Text>
        ) : null}
      </CollectionOverview>
    );
  };

  renderPage = (colors: CollectionArtwork) => {
    const {followed, data, publishTime, company, loaded, description, webUrl, title} = this.state;
    return (
      <components.PageContainer
        title={locales.ALBUM}
        headerStyle={{backgroundColor: colors.top, borderBottomWidth: 0}}
        goBack={this.goBack}
        onTop={this.onTop}
        rightIcon={
          loaded
            ? () => (
                <OverflowMenu
                  onInsertNext={data.length ? this.addToPlaylist : undefined}
                  followed={!!followed}
                  onLike={followed === null ? undefined : this.onLikeAlbum}
                  favoriteSource={this.props.source?.name}
                  onWebview={webUrl ? this.onWebview : undefined}
                  onCopy={title ? this.onCopy : undefined}
                  onOpenUrl={webUrl ? this.onOpenUrl : undefined}
                  onShare={webUrl ? this.onShare : undefined}
                />
              )
            : undefined
        }
      >
        <ReactNative.FlatList
          ref={this.list}
          data={data}
          keyExtractor={(item, index) =>
            `${item.sourceRef?.trackId ?? item.id ?? 'track'}:${index}`
          }
          renderItem={this._renderItem}
          ListHeaderComponent={this.renderHeader(colors)}
          ListFooterComponent={
            loaded ? (
              <AlbumCredits publishTime={publishTime} company={company} description={description} />
            ) : undefined
          }
          contentContainerStyle={E.list}
        />
      </components.PageContainer>
    );
  };

  render() {
    return <CollectionSurface artwork={this.state.albumImg}>{this.renderPage}</CollectionSurface>;
  }
}
const E = ReactNative.StyleSheet.create({
  list: {paddingBottom: 16},
  subtitle: {textAlign: 'center', fontSize: 14, color: palette.secondaryText},
  actions: {flexDirection: 'row', gap: 12, marginTop: 6, alignItems: 'center'},
  byline: {minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 4},
  play: {
    minWidth: 76,
    minHeight: 48,
    borderRadius: 24,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  secondary: {
    width: 48,
    minHeight: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {opacity: 0.72},
  status: {alignItems: 'center', gap: 8},
});
export default AlbumPage;

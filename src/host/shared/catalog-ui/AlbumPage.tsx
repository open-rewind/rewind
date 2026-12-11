import {themedStyles} from '../rewind-ui/theme/useDisplayColors';
import {DisplayThemeContext} from '@openrewind/core';
import {playTracks, insertTracks} from '../rewind-ui/player/commands';
import {showTrackDetails} from '../rewind-ui/modals/commands';
import {SwipeTrackRow} from '../rewind-ui/features/tracks/SwipeTrackRow';
import type {ScreenProps, Navigation} from '../rewind-ui/navigation/types';
import type {TrackFields} from './services/track';
import {isOnlineProvider, type Provider} from './services/providers';
import type {ArtistRoute, MusicSource} from '@openrewind/music';
import {
  CollectionOverview,
  CollectionSurface,
  CollectionTransport,
  type CollectionArtwork,
} from './CollectionHeader';
import {errorMessage} from '../rewind-ui/utils/types';
import {toast} from '../rewind-ui/native/toast';
import Clipboard from '@react-native-clipboard/clipboard';
import Text from '../rewind-ui/components/Text';
import * as React from 'react';
import * as ReactNative from 'react-native';
import * as components from '../rewind-ui/components/index';
import OverflowMenu from '../rewind-ui/features/tracks/OverflowMenu';
import locales from '../rewind-ui/locales/index';
import * as utils from '../rewind-ui/utils/index';
import queue from '../rewind-ui/player/videoActions';
import AlbumCredits from './album/AlbumCredits';
import AlbumDownload from './album/AlbumDownload';
import CollectionFavorite from '../../rewind-library/CollectionFavorite';
import {getContext} from '../rewind-ui/runtime';
import {fromTrack} from './services/cordisTracks';
import {getAlias, getSinger} from './services/trackFields';

interface State {
  albumImg: string;
  data: TrackFields[];
  loaded: boolean;
  error?: string;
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
  static contextType = DisplayThemeContext;

  private readonly list = React.createRef<ReactNative.FlatList<TrackFields>>();
  private reading?: AbortController;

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
    if (data.length)
      return playTracks({
        song: data[0],
        tracks: data,
        index: 0,
        api,
        shuffle: false,
        contextTitle: this.props.route.params.title,
      });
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
        onPress={() => {
          return playTracks({
            song: item,
            tracks: data,
            index,
            api,
            shuffle: false,
            contextTitle: this.props.route.params.title,
          });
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
    title: this.props.route.params.title,
    publishTime: null,
    company: null,
    description: null,
    duration: 0,
  };
  componentDidMount() {
    void this.getAlbum();
  }
  componentDidUpdate(previous: Props & {source?: MusicSource}) {
    if (previous.source !== this.props.source) void this.getAlbum();
  }
  componentWillUnmount() {
    this.reading?.abort();
  }
  renderHeader = (colors: CollectionArtwork) => {
    const themeColors = this.context as React.ContextType<typeof DisplayThemeContext>;
    const E = resolveEStyles(themeColors);

    const {data, albumImg, title, artist, artistPage, loaded, error, duration} = this.state;
    const api = this.api;
    const source = this.props.source;
    const subtitle = [
      source?.name,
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
              <components.Icon name="chevron-right" size={16} color={themeColors.secondaryText} />
            </ReactNative.Pressable>
          ) : (
            artist
          )
        }
        subtitle={subtitle}
      >
        {!!data.length && (
          <CollectionTransport
            play={this.onPlayAll}
            shuffle={() => {
              const index = Math.floor(Math.random() * data.length);
              void playTracks({
                song: data[index],
                tracks: data,
                index,
                api,
                shuffle: true,
                contextTitle: title,
              });
            }}
          />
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
    const themeColors = this.context as React.ContextType<typeof DisplayThemeContext>;
    const E = resolveEStyles(themeColors);

    const {data, publishTime, company, loaded, description, webUrl, title, albumImg, artist} =
      this.state;
    const {sourceId, id} = this.props.route.params;
    const {source} = this.props;
    return (
      <components.PageContainer
        title={locales.ALBUM}
        headerStyle={{backgroundColor: colors.top, borderBottomWidth: 0}}
        goBack={this.goBack}
        onTop={this.onTop}
        rightIcon={
          title
            ? () => (
                <ReactNative.View style={E.actions}>
                  <CollectionFavorite
                    ctx={getContext()}
                    source={source}
                    item={{kind: 'album', sourceId, id, title, artwork: albumImg, byline: artist}}
                  />
                  {!!data.length && <AlbumDownload items={data} sourceId={sourceId} id={id} />}
                  {loaded && (
                    <OverflowMenu
                      triggerStyle={E.headerAction}
                      onInsertNext={data.length ? this.addToPlaylist : undefined}
                      followed={false}
                      onWebview={webUrl ? this.onWebview : undefined}
                      onCopy={loaded && title ? this.onCopy : undefined}
                      onOpenUrl={webUrl ? this.onOpenUrl : undefined}
                      onShare={webUrl ? this.onShare : undefined}
                    />
                  )}
                </ReactNative.View>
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
const resolveEStyles = themedStyles((themeColors) =>
  ReactNative.StyleSheet.create({
    list: {paddingBottom: 16},
    subtitle: {textAlign: 'center', fontSize: 14, color: themeColors.secondaryText},
    actions: {flexDirection: 'row', gap: 8, alignItems: 'center'},
    headerAction: {
      minWidth: 40,
      minHeight: 40,
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: themeColors.bar,
    },
    byline: {minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 4},
    status: {alignItems: 'center', gap: 8},
  }),
);
export default AlbumPage;

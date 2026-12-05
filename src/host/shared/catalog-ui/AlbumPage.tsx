import {playTracks, insertTracks} from '../rewind-ui/player/commands';
import {showTrackDetails} from '../rewind-ui/modals/commands';
import {SwipeTrackRow} from '../rewind-ui/features/tracks/SwipeTrackRow';
import type {ScreenProps, Navigation} from '../rewind-ui/navigation/types';
import type {TrackFields, TrackId} from './services/track';
import type {OnlineProvider} from './services/providers';
import {CollectionOverview, CollectionSurface, type CollectionArtwork} from './CollectionHeader';
import {errorMessage} from '../rewind-ui/utils/types';
import {toast} from '../rewind-ui/native/toast';
import Clipboard from '@react-native-clipboard/clipboard';
import Text from '../rewind-ui/components/Text';
import * as React from 'react';
import * as ReactNative from 'react-native';
import * as components from '../rewind-ui/components/index';
import OverflowMenu from '../rewind-ui/features/tracks/OverflowMenu';
import providers, {isOnlineProvider} from './services/providers';
import {palette} from '../rewind-ui/theme/constants';
import locales from '../rewind-ui/locales/index';
import * as utils from '../rewind-ui/utils/index';
import queue from '../rewind-ui/player/videoActions';
import * as sharedUrlsModule from './services/sharedUrls';
import AlbumCredits from './album/AlbumCredits';
import AlbumDownload from './album/AlbumDownload';
import {neteaseArtwork} from './services/netease/artwork';
import {sourceIds} from './services/sourceIds';
import {emitter} from '../rewind-ui/events';
import names from '../rewind-ui/events/names';
import {getContext} from '../rewind-ui/runtime';
import {officialAlbumDetails} from './services/officialCatalog';
import {fromTrack} from './services/cordisTracks';
import {getAlias, getSinger} from './services/trackFields';

interface State {
  albumImg: string;
  api: OnlineProvider;
  id: TrackId | null;
  data: TrackFields[];
  loaded: boolean;
  error?: string;
  followed: boolean | null;
  title?: string;
  artist?: string;
  publishTime?: string | null;
  company?: string | null;
  description?: string | null;
  duration?: number;
}
class AlbumPage extends React.PureComponent<
  Pick<ScreenProps<'AlbumPage'>, 'route'> & {navigation: Navigation},
  State
> {
  private readonly list = React.createRef<ReactNative.FlatList<TrackFields>>();
  private readonly requests = new AbortController();
  private reading?: AbortController;
  private mounted = false;
  private savingFavorite = false;

  getAlbum = async () => {
    const {item, api} = this.props.route.params;
    if (!isOnlineProvider(api)) return;
    this.reading?.abort();
    const request = new AbortController();
    this.reading = request;
    const id = api === 'netEase' ? item.id : item.albumMID || item.mid || item.albummid;
    const title = item.albumName || item.name || item.albumname;
    const artwork =
      api === 'netEase'
        ? (neteaseArtwork(item.picUrl, 500) ?? '')
        : id
          ? `https://y.gtimg.cn/music/photo_new/T002R500x500M000${id}.jpg`
          : '';
    this.setState({api, title, albumImg: artwork, error: undefined, loaded: false, followed: null});
    try {
      if (id == null || id === '') throw new Error('专辑缺少标识');
      const adapter = officialAlbumDetails(getContext().sources.get(sourceIds[api]));
      if (!adapter) throw new Error('当前音源未提供专辑详情');
      const album = await adapter.read(String(id), request.signal);
      if (request.signal.aborted) return;
      this.setState({
        id,
        data: album.tracks.map(fromTrack),
        duration: album.tracks.reduce((sum, track) => sum + (track.durationMs ?? 0), 0) / 1000,
        title: album.title || title,
        artist: album.artist ?? undefined,
        albumImg: album.artwork ?? artwork,
        publishTime:
          typeof album.published === 'number'
            ? utils.timeFormatter.localeString(album.published)
            : album.published,
        company: album.company,
        description: album.description,
        loaded: true,
      });
      if (adapter.favorite) {
        void adapter.favorite.has(String(id), request.signal).then(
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
  onPlayAll = () => {
    const state = this.state;
    const {api, data} = state;
    if (data.length) return playTracks({song: data[0], tracks: data, index: 0, api, mode: 'list'});
  };
  addToPlaylist = () => {
    const state = this.state;
    const {api, data} = state;
    if (data.length) return insertTracks({tracks: data, api});
  };
  onWebview = () => {
    const url = this.getSharedLink();
    this.props.navigation.navigate('WebViewPage', {
      url,
    });
  };
  onCopy = () => {
    const title = this.state.title;
    Clipboard.setString(title!);
    toast(`${locales.COPIED} ${title}`);
  };
  onOpenUrl = () => {
    const e = this.getSharedLink();
    ReactNative.Linking.openURL(e);
  };
  onShare = () => {
    const message = this.getSharedLink();
    ReactNative.Share.share({
      message,
    });
  };
  getSharedLink = () => {
    const state = this.state;
    const {api, id} = state;
    return sharedUrlsModule.sharedUrls[api].album + id;
  };
  onLikeAlbumImpl = async () => {
    const {api, followed, id} = this.state;
    if (id == null || followed === null || this.savingFavorite) return;
    const favorite = officialAlbumDetails(getContext().sources.get(sourceIds[api]))?.favorite;
    if (!favorite) return;
    this.savingFavorite = true;
    try {
      await favorite.set(String(id), !followed, this.requests.signal);
      if (this.mounted) this.setState({followed: !followed});
      emitter.emit(names.AlbumCollectionChanged, sourceIds[api]);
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
    const {api, data} = this.state;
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
        showMV={!!video}
        onMV={() => video && queue.playMV(video, api)}
        songItem={item}
      />
    );
  };
  state: State = {
    albumImg: '',
    api: providers.netEase,
    id: null,
    data: [],
    loaded: false,
    followed: null,
    title: '',
    publishTime: null,
    company: null,
    description: null,
    duration: 0,
  };
  componentDidMount() {
    this.mounted = true;
    void this.getAlbum();
  }
  componentWillUnmount() {
    this.mounted = false;
    this.reading?.abort();
    this.requests.abort();
  }
  renderHeader = (colors: CollectionArtwork) => {
    const {api, data, albumImg, title, artist, loaded, error, duration} = this.state;
    const subtitle = [
      api === 'netEase' ? locales.NETEASE_MUSIC : locales.QQ_MUSIC,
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
        byline={artist}
        subtitle={subtitle}
      >
        {data.length > 0 && (
          <ReactNative.View style={E.actions}>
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
              onPress={this.onPlayAll}
              style={({pressed}) => [
                E.play,
                {backgroundColor: colors.controls.accent},
                pressed && E.pressed,
              ]}
            >
              <components.Icon name="play" size={22} color={palette.onAccent} />
              <Text style={E.playText}>{locales.PLAY_ALBUM}</Text>
            </ReactNative.Pressable>
            {this.state.id != null && <AlbumDownload items={data} api={api} id={this.state.id} />}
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
    const {followed, data, publishTime, company, loaded, description} = this.state;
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
                  onWebview={this.onWebview}
                  onCopy={this.onCopy}
                  onOpenUrl={this.onOpenUrl}
                  onShare={this.onShare}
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
  actions: {flexDirection: 'row', gap: 10, marginTop: 6, width: '100%', maxWidth: 360},
  play: {
    flex: 1,
    minHeight: 48,
    borderRadius: 24,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  playText: {
    flexShrink: 1,
    textAlign: 'center',
    color: palette.onAccent,
    fontSize: 16,
    fontWeight: '700',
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

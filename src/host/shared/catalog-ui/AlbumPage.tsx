import {playTracks, insertTracks} from '../rewind-ui/player/commands';
import {showTrackDetails} from '../rewind-ui/modals/commands';
import {SwipeTrackRow} from '../rewind-ui/features/tracks/SwipeTrackRow';
import type {ScreenProps, Navigation} from '../rewind-ui/navigation/types';
import type {TrackFields, TrackId, Artist} from './services/track';
import type {OnlineProvider} from './services/providers';
import {CollectionOverview, useCollectionArtwork, type CollectionArtwork} from './CollectionHeader';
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
import * as services from './services/index';
import * as utils from '../rewind-ui/utils/index';
import queue from '../rewind-ui/player/videoActions';
import * as sharedUrlsModule from './services/sharedUrls';
import Description from './album/Description';
import AlbumDownload from './album/AlbumDownload';
import {neteaseArtwork} from './services/netease/artwork';
import {emitter} from '../rewind-ui/events';
import names from '../rewind-ui/events/names';

function AlbumSurface({
  artwork,
  children,
}: {
  artwork: string;
  children(colors: CollectionArtwork): React.ReactNode;
}) {
  return children(useCollectionArtwork(artwork));
}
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
  showModal: boolean;
  duration?: number;
}
class AlbumPage extends React.PureComponent<
  Pick<ScreenProps<'AlbumPage'>, 'route'> & {navigation: Navigation},
  State
> {
  private readonly list = React.createRef<ReactNative.FlatList<TrackFields>>();
  private readonly requests = new AbortController();
  private mounted = false;
  private savingFavorite = false;

  getDurationSum = (e: TrackFields[], api = this.state.api) => {
    if (api == providers.netEase) {
      return e.reduce((acc, item) => acc + (item.duration ?? item.dt ?? 0), 0) / 1000;
    }
    if (api === providers.qqMusic) {
      return e.reduce((acc, item) => acc + (item.interval ?? 0), 0);
    }
  };
  netEaseAlbum = async (id: TrackId) => {
    const response = await services.Netease.withSignal(this.requests.signal).album(id);
    if (!this.mounted) return;
    if (response?.code !== 200) throw new Error(response?.message || locales.ERROR);
    const album = response.album;
    if (!album) throw new Error('专辑响应缺少专辑信息');
    const songs = response.songs ?? album.songs;
    if (!songs) throw new Error('专辑响应缺少曲目列表');
    this.setState({
      data: songs,
      loaded: true,
      id,
      title: album.name ?? this.state.title,
      artist:
        album.artists
          ?.map(({name}) => name)
          .filter(Boolean)
          .join(' / ') || album.artist?.name,
      albumImg: neteaseArtwork(album.picUrl, 500) ?? this.state.albumImg,
      publishTime: album.publishTime ? utils.timeFormatter.localeString(album.publishTime) : null,
      company: album.company,
      description: album.description,
      duration: this.getDurationSum(songs, 'netEase'),
    });
    void this.netEaseIsLikedAlbum(id).catch((error) => {
      if (this.mounted) toast(errorMessage(error));
    });
  };
  qqMusicAlbum = async (id: TrackId) => {
    const response = await services.QQMusic.withSignal(this.requests.signal).album_song(id);
    if (!this.mounted) return;
    if (!response) throw new Error('专辑响应缺少专辑信息');
    const {aDate, company, desc, list, name, singername} = response;
    if (!list) throw new Error('专辑响应缺少曲目列表');
    this.setState({
      data: list,
      loaded: true,
      id,
      title: name || this.state.title,
      artist: singername,
      publishTime: aDate,
      company,
      description: desc,
      duration: this.getDurationSum(list, 'qqMusic'),
    });
  };
  getAlbum = async () => {
    const {item, api} = this.props.route.params;
    if (!isOnlineProvider(api)) return;
    this.setState({api, error: undefined, loaded: false});
    try {
      if (api === 'netEase') {
        if (item.id == null) throw new Error('专辑缺少标识');
        this.setState({
          title: item.name,
          albumImg: neteaseArtwork(item.picUrl, 500) ?? '',
        });
        await this.netEaseAlbum(item.id);
      } else {
        const mid = item.albumMID || item.mid || item.albummid;
        if (!mid) throw new Error('专辑缺少标识');
        const albumImg = `https://y.gtimg.cn/music/photo_new/T002R500x500M000${mid}.jpg`;
        this.setState({title: item.albumName || item.name || item.albumname, albumImg});
        await this.qqMusicAlbum(mid);
      }
    } catch (error) {
      if (this.mounted) this.setState({error: errorMessage(error)});
    }
  };
  goBack = () => {
    this.props.navigation.goBack();
  };
  onDesc = () => {
    this.setState({
      showModal: true,
    });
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
    if (api !== 'netEase' || id == null || followed === null || this.savingFavorite) return;
    this.savingFavorite = true;
    try {
      const response = await services.Netease.sublist_album_add({
        id,
        op: followed ? 'unsub' : 'sub',
      });
      if (response?.code !== 200) throw new Error(response?.message || locales.ERROR);
      if (this.mounted) this.setState({followed: !followed});
      emitter.emit(names.AlbumCollectionChanged, api);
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
  netEaseIsLikedAlbum = async (id: TrackId) => {
    const response = await services.Netease.withSignal(this.requests.signal).sublist_album({
      limit: 1000,
    });
    if (this.mounted && response?.code === 200 && Array.isArray(response.data)) {
      this.setState({
        followed: response.data.some((album) => String(album.id) === String(id)),
      });
    }
  };
  onTop = () => {
    this.list.current?.scrollToOffset({offset: 0});
  };
  formatListItem = (e: TrackFields) => {
    const t: {
      song?: string;
      singer?: string | Artist[];
      duration?: string;
      alias?: string;
      showMV?: boolean;
    } = {};
    const api = this.state.api;
    if (api === providers.netEase) {
      t.song = e.name;
      t.singer = e.artists ?? e.ar;
      t.duration = utils.timeFormatter.parseTime((e.duration ?? e.dt ?? 0) / 1000);
      t.alias = e.transNames?.[0];
      t.showMV = !!(e.mvid || e.mv);
    } else if (api === providers.qqMusic) {
      t.song = e.songname ?? e.name;
      t.singer = e.singer;
      t.duration = utils.timeFormatter.parseTime(e.interval);
      const o = (typeof e.mv === 'object' ? e.mv?.vid : undefined) || e.vid;
      t.showMV = typeof o === 'string' && o.length > 0;
    }
    return t;
  };
  onMV = (e: TrackFields) => {
    let t;
    const api = this.state.api;
    if (api === providers.netEase) {
      t = (typeof e.mv === 'number' ? e.mv : undefined) || e.mvid;
    } else if (api === providers.qqMusic) {
      t = (typeof e.mv === 'object' ? e.mv?.vid : undefined) || e.vid;
    }
    queue.playMV(t!, api);
  };
  _renderItem = ({item, index}: {item: TrackFields; index: number}) => {
    const state = this.state;
    const {api, data} = state;
    const s = this.formatListItem(item);
    return (
      <SwipeTrackRow
        api={api}
        index={index}
        song={s.song}
        album={s.duration}
        singer={s.singer}
        onPress={function () {
          return playTracks({song: item, tracks: data, index, api, mode: 'list'});
        }}
        addToQueue={function () {
          return insertTracks({tracks: [item], api});
        }}
        detail={function () {
          return showTrackDetails({song: item, index, api});
        }}
        alias={s.alias}
        showMV={s.showMV}
        onMV={() => {
          return this.onMV(item);
        }}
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
    showModal: false,
    duration: 0,
  };
  componentDidMount() {
    this.mounted = true;
    void this.getAlbum();
  }
  componentWillUnmount() {
    this.mounted = false;
    this.requests.abort();
  }
  renderHeader = (colors: CollectionArtwork) => {
    const {api, data, albumImg, publishTime, title, artist, loaded, error, duration} = this.state;
    const subtitle = [
      api === 'netEase' ? locales.NETEASE_MUSIC : locales.QQ_MUSIC,
      publishTime,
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
              style={({pressed}) => [E.secondary, pressed && E.pressed]}
            >
              <components.Icon name="shuffle" size={22} color={palette.text} />
            </ReactNative.Pressable>
            <ReactNative.Pressable
              accessibilityRole="button"
              onPress={this.onPlayAll}
              style={({pressed}) => [E.play, pressed && E.pressed]}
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
          <ReactNative.ActivityIndicator accessibilityRole="progressbar" color={palette.accent} />
        ) : data.length === 0 ? (
          <Text style={E.subtitle}>{locales.ALBUM_EMPTY}</Text>
        ) : null}
      </CollectionOverview>
    );
  };

  renderPage = (colors: CollectionArtwork) => {
    const {followed, data, albumImg, publishTime, company, loaded, showModal, description} =
      this.state;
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
            `${item.id ?? item.mid ?? item.songmid ?? 'track'}:${index}`
          }
          renderItem={this._renderItem}
          ListHeaderComponent={this.renderHeader(colors)}
          ListFooterComponent={
            loaded && data.length > 0 ? (
              <ReactNative.Pressable
                accessibilityRole="button"
                accessibilityLabel={locales.ALBUM_INFO}
                onPress={this.onDesc}
                style={E.footer}
              >
                <Text style={E.credits}>
                  {[publishTime, company].filter(Boolean).join(' · ') || locales.ALBUM_INFO}
                </Text>
                <components.Icon
                  name="information-outline"
                  size={18}
                  color={palette.secondaryText}
                />
              </ReactNative.Pressable>
            ) : undefined
          }
          contentContainerStyle={E.list}
        />
        {showModal && (
          <Description
            showModal={showModal}
            albumImg={albumImg}
            onClose={() => {
              return this.setState({
                showModal: false,
              });
            }}
            company={company}
            publishTime={publishTime}
            description={description}
          />
        )}
      </components.PageContainer>
    );
  };

  render() {
    return <AlbumSurface artwork={this.state.albumImg}>{this.renderPage}</AlbumSurface>;
  }
}
const E = ReactNative.StyleSheet.create({
  list: {paddingBottom: 16},
  footer: {
    minHeight: 56,
    paddingHorizontal: 20,
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  credits: {flex: 1, color: palette.secondaryText, fontSize: 13},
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
    backgroundColor: palette.accent,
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
    backgroundColor: palette.surface,
  },
  pressed: {opacity: 0.72},
  status: {alignItems: 'center', gap: 8},
});
export default AlbumPage;

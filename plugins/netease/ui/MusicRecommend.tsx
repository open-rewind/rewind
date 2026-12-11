import {playTracks, insertTracks} from '../../../src/host/shared/rewind-ui/player/commands';
import {playlistRoute} from '../../../src/host/shared/catalog-ui/services/entityRoutes';
import {showTrackDetails} from '../../../src/host/shared/rewind-ui/modals/commands';
import SongRow from '../../../src/host/shared/rewind-ui/features/tracks/SongRow';
import {toast} from '../../../src/host/shared/rewind-ui/native/toast';
import * as immer from 'immer';
import * as React from 'react';
import * as ReactNative from 'react-native';
import * as reactNativeSpringScrollview from '../../../src/host/shared/rewind-ui/components/Scrolling';
import * as components from '../../../src/host/shared/rewind-ui/components/index';
import TabbedViewPager from '../../../src/host/shared/rewind-ui/native/TabbedViewPager';
import providers from '../../../src/host/shared/catalog-ui/services/providers';
import icons from '../../../src/host/shared/rewind-ui/theme/icons';
import locales from '../../../src/host/shared/rewind-ui/locales/index';
import * as services from '../../../src/host/shared/catalog-ui/services/index';
import * as trackInfo from '../../../src/host/shared/catalog-ui/services/trackInfo';
import type {ScreenProps, Navigation} from '../../../src/host/shared/rewind-ui/navigation/types';
import type {TrackFields} from '../../../src/host/shared/catalog-ui/services/track';
import type {Playlist} from '../../../src/host/shared/rewind-ui/storage/models';
import type {Provider} from '../../../src/host/shared/catalog-ui/services/providers';
import type {PagerViewOnPageSelectedEvent} from 'react-native-pager-view';
import {errorMessage} from '../../../src/host/shared/rewind-ui/utils/types';
import TrackListPlaceholder from '../../../src/host/shared/rewind-ui/components/TrackListPlaceholder';
import EmptyState from '../../../src/host/shared/rewind-ui/components/EmptyState';
import MediaRow from '../../../src/host/shared/rewind-ui/components/MediaRow';
import {neteaseArtwork} from '../../../src/host/shared/catalog-ui/services/netease/artwork';
const tabNames = [locales.ARTIST_SONGS, locales.MIX];
const l: Record<string, string> = {};
l[locales.ARTIST_SONGS] = '1';
l[locales.MIX] = '2';
const k = l;
interface State {
  api: Provider;
  data: TrackFields[];
  loaded: boolean;
  playlistData: Playlist[];
  songError: string;
  playlistError: string;
  tabIndex: number;
  dislikeMode: boolean;
}
class MusicRecommend extends React.Component<
  Pick<ScreenProps<'MusicRecommend'>, 'route'> & {navigation: Navigation},
  State
> {
  requestVersion = 0;
  _songScrollView: reactNativeSpringScrollview.SpringScrollView | null = null;
  _playlistScrollView: reactNativeSpringScrollview.SpringScrollView | null = null;
  backSubscription?: ReactNative.NativeEventSubscription;
  state: State = {
    api: providers.netEase,
    data: [],
    loaded: false,
    playlistData: [],
    songError: '',
    playlistError: '',
    tabIndex: 0,
    dislikeMode: false,
  };
  onBackPress = () => {
    const dislikeMode = this.state.dislikeMode;
    return (
      !!dislikeMode &&
      (this.setState({
        dislikeMode: !dislikeMode,
      }),
      true)
    );
  };
  reload = () => {
    this.setState({loaded: false, songError: '', playlistError: ''});
    void this.getRe();
  };
  getRe = async () => {
    const request = ++this.requestVersion;
    const [songResult, playlistResult] = await Promise.allSettled([
      this.getReSongs(request),
      this.getRePlaylist(request),
    ]);
    if (request !== this.requestVersion) return;
    const songError = songResult.status === 'rejected' ? errorMessage(songResult.reason) : '';
    const playlistError =
      playlistResult.status === 'rejected' ? errorMessage(playlistResult.reason) : '';
    if (songError) toast(songError);
    if (playlistError) toast(playlistError);
    this.setState({loaded: true, songError, playlistError});
  };
  getReSongs = async (request: number) => {
    const response = await services.Netease.recommend_songs();
    if (request !== this.requestVersion) return;
    if (response.code === 301) {
      toast(locales.NETEASE_NOT_LOGIN);
      this.props.navigation.navigate('NeteaseLogin');
      return;
    }
    if (response.code !== 200 || !response.recommend)
      throw new Error(response.message || response.msg || `推荐歌曲读取失败（${response.code}）`);
    this.setState({data: response.recommend});
  };
  getRePlaylist = async (request = this.requestVersion) => {
    const response = await services.Netease.recommend_playlists();
    if (request !== this.requestVersion) return;
    if (response.code === 301) {
      toast(locales.NETEASE_NOT_LOGIN);
      this.props.navigation.navigate('NeteaseLogin');
      return;
    }
    if (response?.code === 200 && response.recommend) {
      this.setState({
        playlistData: response.recommend,
      });
    } else
      throw new Error(response.message || response.msg || `推荐歌单读取失败（${response.code}）`);
  };
  onTop = () => {
    (this.state.tabIndex === 0 ? this._songScrollView : this._playlistScrollView)?.scrollToBegin();
  };
  handlePageSelected = (e: PagerViewOnPageSelectedEvent) => {
    const position = e.nativeEvent.position;
    this.setState({
      tabIndex: position,
    });
  };
  _renderScenes = (e: string) => {
    const state = this.state;
    const {data, playlistData} = state;
    switch (e) {
      case '1':
        if (data?.length > 0) {
          return (
            <reactNativeSpringScrollview.SpringScrollView
              ref={(e) => {
                this._songScrollView = e;
              }}
            >
              {data.map((e, t) =>
                this._renderItem({
                  item: e,
                  index: t,
                }),
              )}
              <components.EmptyFooter />
            </reactNativeSpringScrollview.SpringScrollView>
          );
        }
        return this.state.loaded ? (
          <EmptyState
            icon="music-note"
            title={state.songError ? '推荐歌曲读取失败' : '暂无每日推荐歌曲'}
            description={state.songError || '网易云未下发今日推荐，可检查个性化推荐设置后重试。'}
            action={{label: '重新加载', onPress: this.reload}}
          />
        ) : (
          <TrackListPlaceholder />
        );
      case '2':
        if (playlistData?.length > 0) {
          return (
            <reactNativeSpringScrollview.SpringScrollView
              contentContainerStyle={{paddingHorizontal: 20}}
              ref={(e) => {
                this._playlistScrollView = e;
              }}
            >
              {playlistData.map(this.renderPlaylist)}
              <components.EmptyFooter />
            </reactNativeSpringScrollview.SpringScrollView>
          );
        }
        return this.state.loaded ? (
          <EmptyState
            icon="playlist-music"
            title={state.playlistError ? '推荐歌单读取失败' : '暂无每日推荐歌单'}
            description={state.playlistError || undefined}
            action={{label: '重新加载', onPress: this.reload}}
          />
        ) : (
          <components.Spinkit />
        );
      default:
        return null;
    }
  };
  _renderItem = ({item, index}: {item: TrackFields; index: number}) => {
    const state = this.state;
    const {api, data, dislikeMode} = state;
    const u = trackInfo.extractFullInfo(item);
    const onPress = dislikeMode
      ? () => {
          return this.onDisklikeSong(item, index);
        }
      : function () {
          return playTracks({song: item, tracks: data, index, api});
        };
    return (
      <SongRow
        key={item.id ?? index}
        img={u.img}
        song={u.song}
        album={u.album}
        singer={u.singer}
        onPress={onPress}
        detail={function () {
          return showTrackDetails({song: item, index, api});
        }}
        addToQueue={function () {
          return insertTracks({tracks: [item], api});
        }}
        songItem={item}
      />
    );
  };
  renderPlaylist = (item: Playlist, index: number) => {
    return (
      <MediaRow
        key={item.id ?? index}
        artwork={neteaseArtwork(item.picUrl, 200)}
        title={item.name ?? ''}
        subtitle={item.copywriter}
        onPress={() => {
          return this.onPlaylist(item);
        }}
      />
    );
  };
  onPlaylist = (playlist: Playlist) => {
    const route = playlistRoute({playlist, api: providers.netEase});
    if (route) this.props.navigation.navigate('PlaylistPage', route);
  };
  onDisklikeSong = async (song: TrackFields, index: number) => {
    const request = this.requestVersion;
    try {
      if (song.id == null) throw new Error('歌曲缺少标识');
      const response = await services.Netease.recommend_dislike({
        id: song.id,
      });
      if (request !== this.requestVersion || this.state.data[index] !== song) return;
      if (response.code !== 200 || !response.data)
        throw new Error(response.message || locales.ERROR);
      const replacement = response.data;
      const data = immer.produce(this.state.data, (draft) => {
        draft[index] = replacement;
      });
      this.setState({
        data,
      });
    } catch (error) {
      if (request === this.requestVersion) toast(errorMessage(error));
    }
  };
  componentDidMount() {
    this.backSubscription = ReactNative.BackHandler.addEventListener(
      'hardwareBackPress',
      this.onBackPress,
    );
    this.getRe();
  }
  componentWillUnmount() {
    this.requestVersion++;
    this.backSubscription?.remove();
  }
  render() {
    const dislikeMode = this.state.dislikeMode;
    return (
      <components.PageContainer
        largeTitle
        title={locales.RECOMMEND}
        goBack={() => {
          return this.props.navigation.goBack();
        }}
        onTop={this.onTop}
        rightIcon={{
          name: dislikeMode ? icons.DELETE_OUTLINE : icons.DELETE,
          accessibilityLabel: dislikeMode ? '结束推荐偏好调整' : '标记不感兴趣的歌曲',
          onPress: () => {
            return this.setState({
              dislikeMode: !dislikeMode,
            });
          },
        }}
      >
        <TabbedViewPager tabNames={tabNames} onPageSelected={this.handlePageSelected}>
          {tabNames.map((t, key) => (
            <ReactNative.View
              key={key}
              style={{
                flex: 1,
                paddingBottom: 50,
              }}
            >
              {this._renderScenes(k[t])}
            </ReactNative.View>
          ))}
        </TabbedViewPager>
      </components.PageContainer>
    );
  }
}
export default MusicRecommend;

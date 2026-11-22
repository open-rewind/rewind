import type {ScreenProps, Navigation} from '../../rewind/src/navigation/types';
import type {TrackFields, TrackId} from '../../rewind/src/services/track';
import type {SearchEntity} from '../../rewind/src/services/searchEntities';
import type {OnlineProvider} from '../../rewind/src/services/providers';
import type {SpringScrollView} from '../../rewind/src/components/Scrolling';
import {errorMessage} from '../../rewind/src/utils/types';
import {toast} from '../../rewind/src/native/toast';
import Clipboard from '@react-native-clipboard/clipboard';
import * as React from 'react';
import * as ReactNative from 'react-native';
import * as components from '../../rewind/src/components/index';
import OverflowMenu from '../../rewind/src/features/tracks/OverflowMenu';
import providers, {isOnlineProvider} from '../../rewind/src/services/providers';
import * as constants from '../../rewind/src/theme/constants';
import icons from '../../rewind/src/theme/icons';
import locales from '../../rewind/src/locales/index';
import * as services from '../../rewind/src/services/index';
import * as utils from '../../rewind/src/utils/index';
import * as sharedUrlsModule from '../../rewind/src/services/sharedUrls';
import ArtistAlbums from '../../rewind/src/features/artists/ArtistAlbums';
import ArtistVideos from '../../rewind/src/features/artists/ArtistVideos';
import albumPagination from '../../rewind/src/features/artists/albumPagination';
import artistAliases from '../../rewind/src/features/artists/artistAliases';
import ArtistSongs from '../../rewind/src/features/artists/ArtistSongs';
import styles from '../../rewind/src/features/artists/styles';
export const RELEASE_MODE = {
  all: 'all',
  albums: 'albums',
  singlesAndEps: 'singlesAndEps',
} as const;
type ReleaseMode = keyof typeof RELEASE_MODE;
const x = {
  all: '作品',
  albums: '专辑',
  singlesAndEps: '单曲 & EPs',
};
interface State {
  artistName?: string;
  artistImg: string;
  subtitle: string;
  index: number;
  api: OnlineProvider;
  id: TrackId | null;
  hotSongs: TrackFields[];
  albums: SearchEntity[];
  mvs: SearchEntity[];
  followed: boolean | null;
  releaseMode: ReleaseMode;
  albumsGroup: SearchEntity[];
  singlesAndEpsGroup: SearchEntity[];
}
class ArtistPage extends React.PureComponent<
  Pick<ScreenProps<'ArtistPage'>, 'route'> & {navigation: Navigation},
  State
> {
  _list: SpringScrollView | null = null;
  _nativeOffset = {
    x: new ReactNative.Animated.Value(0),
    y: new ReactNative.Animated.Value(0),
  };
  state: State = {
    artistName: '',
    artistImg: '',
    subtitle: '',
    index: 0,
    api: providers.netEase,
    id: null,
    hotSongs: [],
    albums: [],
    mvs: [],
    followed: null,
    releaseMode: RELEASE_MODE.all,
    albumsGroup: [],
    singlesAndEpsGroup: [],
  };
  getNeteaseArtistSongs = async (id: TrackId) => {
    const response = await services.Netease.artist(id);
    if (!response?.artist) {
      return;
    }
    const artist = response.artist;
    this.setState({
      hotSongs: response.hotSongs!,
      followed: artist.followed || false,
      subtitle: artistAliases(artist),
    });
    this.setImgUrl(artist.img1v1Url ? `${artist.img1v1Url}?param=500y500` : null);
  };
  getQQmusicArtistSongs = (e: string) => {
    const request = services.QQMusic.artist_song(e);
    if (!request) throw new Error('歌手缺少来源内标识');
    request
      .then((e) => {
        if (e?.length > 0) {
          this.setState({
            hotSongs: e.map((e) => e.songInfo),
          });
        }
      })
      .catch((error) => toast(errorMessage(error)));
  };
  getArtistInfo = (e: SearchEntity, t: OnlineProvider) => {
    if (e) {
      switch (t) {
        case providers.netEase:
          this.setState({
            artistName: e.name,
            id: e.id!,
          });
          this.getNeteaseArtistSongs(e.id!).catch((error) => toast(errorMessage(error)));
          this.getAlbums(e.id!, t).catch((error) => toast(errorMessage(error)));
          this.getMVs(e.id!, t).catch((error) => toast(errorMessage(error)));
          break;
        case providers.qqMusic: {
          const id = e.singerMID || e.mid;
          const r = `http://y.gtimg.cn/music/photo_new/T001R500x500M000${id}.jpg`;
          const artistName = e.singerName || e.name;
          this.setState({
            artistName,
            id: id!,
          });
          this.setImgUrl(r);
          this.getQQmusicArtistSongs(id!);
          this.getAlbums(id!, t).catch((error) => toast(errorMessage(error)));
          this.getMVs(id!, t).catch((error) => toast(errorMessage(error)));
        }
      }
    }
  };
  getAlbums = async (id: TrackId, api: OnlineProvider) => {
    const albums: SearchEntity[] | undefined = await albumPagination.albums({
      id,
      api,
    });
    if (!albums) throw new Error('歌手专辑响应缺少列表');
    const albumsGroup: SearchEntity[] = [];
    const singlesAndEpsGroup: SearchEntity[] = [];
    for (const album of albums) {
      const full =
        api === providers.qqMusic ? album.albumtype!.includes('专辑') : album.type === '专辑';
      (full ? albumsGroup : singlesAndEpsGroup).push(album);
    }
    this.setState({
      albums,
      albumsGroup,
      singlesAndEpsGroup,
    });
  };
  getMVs = async (id: TrackId, api: OnlineProvider) => {
    this.setState({
      mvs: (await albumPagination.mvs({
        id,
        api,
      }))!,
    });
  };
  setImgUrl = (artistImg?: string | null) => {
    if (artistImg) {
      this.setState({
        artistImg,
      });
    }
  };
  onLikeArtistImpl = () => {
    const state = this.state;
    const {api, followed, id} = state;
    switch (api) {
      case providers.netEase:
        this.netEaseLikeArtist(id!, !followed);
        break;
      case providers.qqMusic:
        this.qqMusicLikeArtist(String(id), !followed);
    }
    this.setState({
      followed: !followed,
    });
    toast(!followed == true ? '已收藏。' : '取消收藏。');
  };
  onLikeArtist = () => {
    const state = this.state;
    const e_followed = state.followed;
    if (e_followed) {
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
            this.onLikeArtistImpl();
          },
        },
      ]);
    } else {
      this.onLikeArtistImpl();
    }
  };
  qqMusicLikeArtist = async (mid: string, isLike: boolean) => {
    const session = await services.QQMusic.getSession();
    await services.QQMusic.like_artist({
      mid,
      cookies: session.cookies,
      userId: session.musicId,
      isLike,
    });
  };
  netEaseLikeArtist = async (id: TrackId, like: boolean) => {
    const response = await services.Netease.sublist_artist_add({
      id,
      op: like === true ? 'sub' : 'unsub',
    });
    if (utils.usable(response) && response.code !== 200) {
      toast(locales.ERROR);
    }
  };
  onTop = () => {
    this._list?.scrollToBegin();
  };
  onReleaseTab = () => {
    let releaseMode_1: ReleaseMode = RELEASE_MODE.all;
    const state = this.state;
    const {index, releaseMode} = state;
    if (index !== 1) {
      this.setState({
        index: 1,
      });
    } else {
      if (releaseMode === RELEASE_MODE.albums) {
        releaseMode_1 = RELEASE_MODE.singlesAndEps;
      } else if (releaseMode === RELEASE_MODE.singlesAndEps) {
        releaseMode_1 = RELEASE_MODE.all;
      } else if (releaseMode === RELEASE_MODE.all) {
        releaseMode_1 = RELEASE_MODE.albums;
      }
      this.setState({
        releaseMode: releaseMode_1,
      });
    }
  };
  onCopy = () => {
    const artistName = this.state.artistName;
    Clipboard.setString(artistName!);
    toast(`${locales.COPIED} ${artistName}`);
  };
  onWebview = () => {
    const url = this.getSharedLink();
    this.props.navigation.navigate('WebViewPage', {
      url,
    });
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
    return sharedUrlsModule.sharedUrls[api].artist + id;
  };
  getAlbumData = (e: SearchEntity[], _api: OnlineProvider, n: ReleaseMode) => {
    const state = this.state;
    const {albumsGroup, singlesAndEpsGroup} = state;
    if (n === RELEASE_MODE.all) {
      return e;
    }
    if (n === RELEASE_MODE.albums) {
      return albumsGroup;
    }
    return singlesAndEpsGroup;
  };
  renderTabs = () => {
    const navigation = this.props.navigation;
    const state = this.state;
    const {index, hotSongs, albums, mvs, api, releaseMode} = state;
    switch (index) {
      case 0:
        if (hotSongs.length > 0) {
          return <ArtistSongs hotSongs={hotSongs} api={api} />;
        }
        return null;
      case 1:
        if (albums.length > 0) {
          return (
            <ArtistAlbums
              albums={this.getAlbumData(albums, api, releaseMode)}
              api={api}
              navigation={navigation}
            />
          );
        }
        return null;
      case 2:
        if (mvs.length > 0) {
          return <ArtistVideos api={api} mvs={mvs} />;
        }
        return null;
    }
  };
  goBack = () => {
    this.props.navigation.goBack();
  };
  componentDidMount() {
    const params = this.props.route.params;
    if (params) {
      const {item, api} = params;
      if (isOnlineProvider(api)) {
        this.getArtistInfo(item, api);
        this.setState({
          api,
          followed: item.is_follow === 1,
        });
      }
    }
  }
  render() {
    const state = this.state;
    const {index, hotSongs, followed, artistImg, artistName, subtitle, albums, mvs, releaseMode} =
      state;
    return (
      <ReactNative.View style={styles.container}>
        <components.Background />
        <components.ParallaxScrollView
          onNativeContentOffsetExtract={this._nativeOffset}
          onRef={(t) => {
            return (this._list = t);
          }}
        >
          <components.ParallaxForeground
            img={artistImg}
            title={artistName}
            alias={subtitle}
            subtitle={[
              `${albums.length} ${locales.ALBUM_COUNT}`,
              `${mvs.length} ${locales.MV_COUNT}`,
            ]}
            animOffsetY={this._nativeOffset.y}
          />
          <ReactNative.View
            style={{
              margin: 15,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-around',
            }}
          >
            <components.TextButton
              text={locales.ARTIST_SONGS}
              style={styles.btnCon}
              textStyle={index === 0 && styles.strong}
              onPress={() => {
                return this.setState({
                  index: 0,
                });
              }}
            />
            <ReactNative.View
              style={{
                alignItems: 'center',
              }}
            >
              <components.TextButton
                text={x[releaseMode]}
                style={styles.btnCon}
                textStyle={index === 1 && styles.strong}
                onPress={this.onReleaseTab}
              />
              <ReactNative.View style={styles.dotContainer}>
                {[RELEASE_MODE.all, RELEASE_MODE.albums, RELEASE_MODE.singlesAndEps].map(
                  (e, key) => (
                    <ReactNative.View
                      key={key}
                      style={[
                        styles.dot,
                        e !== releaseMode && {
                          opacity: 0.4,
                        },
                      ]}
                    />
                  ),
                )}
              </ReactNative.View>
            </ReactNative.View>
            <components.TextButton
              text={locales.ARTIST_MV}
              style={styles.btnCon}
              textStyle={index === 2 && styles.strong}
              onPress={() => {
                return this.setState({
                  index: 2,
                });
              }}
            />
          </ReactNative.View>
          {hotSongs?.length > 0 ? (
            this.renderTabs()
          ) : (
            <components.Spinkit
              style={[
                ReactNative.StyleSheet.absoluteFill,
                {
                  paddingTop: constants.DEVICE_WIDTH + 200,
                },
              ]}
            />
          )}
          <components.EmptyFooter />
        </components.ParallaxScrollView>
        <components.HeaderBar
          headerStyle={[styles.header, utils.animInterpolate.forHeader(this._nativeOffset.y)]}
          title={artistName}
          goBack={this.goBack}
          onTop={this.onTop}
          iconColor={'#eee'}
          fontColor={'#fff'}
          rightIcon={() => {
            return (
              <OverflowMenu
                followed={!!followed}
                onLike={this.onLikeArtist}
                onWebview={this.onWebview}
                onCopy={this.onCopy}
                onOpenUrl={this.onOpenUrl}
                onShare={this.onShare}
              />
            );
          }}
          backIcon={{
            name: icons.WINDOW_CLOSE,
          }}
          blur={true}
          bold={true}
        />
      </ReactNative.View>
    );
  }
}
export default ArtistPage;

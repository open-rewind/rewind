import type {ScreenProps, Navigation} from '../rewind-ui/navigation/types';
import type {TrackFields, TrackId} from './services/track';
import type {SearchEntity} from './services/searchEntities';
import type {OnlineProvider} from './services/providers';
import type {SpringScrollView} from '../rewind-ui/components/Scrolling';
import {errorMessage} from '../rewind-ui/utils/types';
import {toast} from '../rewind-ui/native/toast';
import Text from '../rewind-ui/components/Text';
import Clipboard from '@react-native-clipboard/clipboard';
import * as React from 'react';
import * as ReactNative from 'react-native';
import * as components from '../rewind-ui/components/index';
import OverflowMenu from '../rewind-ui/features/tracks/OverflowMenu';
import providers, {isOnlineProvider} from './services/providers';
import * as constants from '../rewind-ui/theme/constants';
import icons from '../rewind-ui/theme/icons';
import locales from '../rewind-ui/locales/index';
import * as services from './services/index';
import * as utils from '../rewind-ui/utils/index';
import * as sharedUrlsModule from './services/sharedUrls';
import ArtistAlbums from './artists/ArtistAlbums';
import ArtistVideos from './artists/ArtistVideos';
import albumPagination from './artists/albumPagination';
import artistAliases from './artists/artistAliases';
import ArtistSongs from './artists/ArtistSongs';
import styles from './artists/styles';
import {emitter} from '../rewind-ui/events';
import {getContext} from '../rewind-ui/runtime';
import {sourceIds} from './services/sourceIds';
import {offerPlatformPage} from './platformPage';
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
  saving: boolean;
  followError: boolean;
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
    saving: false,
    followError: false,
    releaseMode: RELEASE_MODE.all,
    albumsGroup: [],
    singlesAndEpsGroup: [],
  };
  getNeteaseArtistSongs = async (id: TrackId) => {
    const response = await services.Netease.withSignal(this.lifetime.signal).artist(id);
    if (!response?.artist) throw new Error('无法读取艺人资料');
    const artist = response.artist;
    this.setState({
      hotSongs: response.hotSongs ?? [],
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
          void this.getNeteaseArtistSongs(e.id!).catch((error) => {
            if (!this.lifetime.signal.aborted) toast(errorMessage(error));
          });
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
        api === providers.qqMusic ? album.albumtype?.includes('专辑') : album.type === '专辑';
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
  private savingArtist = false;
  private lifetime = new AbortController();
  loadFollowed = async () => {
    const {api, id} = this.state;
    if (id == null) return;
    const {signal} = this.lifetime;
    this.setState({followError: false});
    try {
      if (api === 'qqMusic') {
        const followed = await services.QQMusic.withSignal(signal).artistFollowed(String(id));
        if (!signal.aborted) this.setState({followed});
        return;
      }
      const source = getContext().sources.get(sourceIds[api]);
      if (!source?.savedCollections) throw new Error('音源未提供艺人收藏');
      let offset: number | undefined = 0;
      let followed = false;
      while (offset !== undefined) {
        const page = await source.savedCollections('artist', {offset, limit: 100, signal});
        signal.throwIfAborted();
        if (page.signedOut) break;
        followed = page.items.some((artist) => artist.id === String(id));
        if (followed || page.next == null || page.next <= offset) break;
        offset = page.next;
      }
      if (!signal.aborted) this.setState({followed});
    } catch (error) {
      if (!signal.aborted) {
        this.setState({followError: true});
        toast(errorMessage(error));
      }
    }
  };
  onLikeArtistImpl = async () => {
    const {api, followed, id} = this.state;
    if (this.savingArtist || id == null || followed === null) return;
    this.savingArtist = true;
    this.setState({saving: true});
    try {
      if (api === 'netEase') await this.netEaseLikeArtist(id, !followed);
      else await this.qqMusicLikeArtist(String(id), !followed);
      if (!this.lifetime.signal.aborted) this.setState({followed: !followed});
      emitter.emit('ArtistCollectionChanged', sourceIds[api]);
    } catch (error) {
      if (this.lifetime.signal.aborted) return;
      try {
        if (await offerPlatformPage(api, 'artist', String(id), error, this.lifetime.signal)) {
          await this.loadFollowed();
          if (!this.lifetime.signal.aborted)
            emitter.emit('ArtistCollectionChanged', sourceIds[api]);
        }
      } catch (cause) {
        if (!this.lifetime.signal.aborted) toast(errorMessage(cause));
      }
    } finally {
      this.savingArtist = false;
      if (!this.lifetime.signal.aborted) this.setState({saving: false});
    }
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
    const response = await services.QQMusic.like_artist({
      mid,
      isLike,
    });
    if (response.code !== 0)
      throw new Error(
        response.message || response.msg || 'QQ 音乐收藏失败（' + response.code + '）',
      );
  };
  netEaseLikeArtist = async (id: TrackId, like: boolean) => {
    const response = await services.Netease.sublist_artist_add({
      id,
      op: like === true ? 'sub' : 'unsub',
    });
    if (!response) throw new Error('网易云音乐未返回收藏结果');
    if (response.code !== 200)
      throw new Error(response.message || '网易云音乐收藏失败（' + response.code + '）');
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
        this.setState({api}, this.loadFollowed);
      }
    }
  }
  componentWillUnmount() {
    this.lifetime.abort();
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
          <ReactNative.Pressable
            accessibilityRole="button"
            accessibilityState={{
              disabled: state.saving || (followed === null && !state.followError),
              selected: followed === true,
            }}
            disabled={state.saving || (followed === null && !state.followError)}
            onPress={state.followError ? this.loadFollowed : this.onLikeArtist}
            style={styles.followButton}
          >
            <components.Icon name={followed ? icons.HEART : icons.HEART_OUTLINE} size={20} />
            <Text>
              {state.followError
                ? '重试收藏状态'
                : state.saving
                  ? '正在保存'
                  : followed === null
                    ? '读取收藏状态'
                    : followed
                      ? '已收藏'
                      : '收藏艺人'}
            </Text>
          </ReactNative.Pressable>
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

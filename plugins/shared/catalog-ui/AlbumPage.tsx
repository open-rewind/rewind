import {playTracks, insertTracks} from '../../rewind/src/player/commands';
import {showTrackDetails} from '../../rewind/src/modals/commands';
import SongRow from '../../rewind/src/features/tracks/SongRow';
import type {ScreenProps, Navigation} from '../../rewind/src/navigation/types';
import type {TrackFields, TrackId, Artist} from '../../rewind/src/services/track';
import type {SearchEntity} from '../../rewind/src/services/searchEntities';
import type {OnlineProvider} from '../../rewind/src/services/providers';
import type {SpringScrollView} from '../../rewind/src/components/Scrolling';
import {errorMessage} from '../../rewind/src/utils/types';
import {toast} from '../../rewind/src/native/toast';
import Clipboard from '@react-native-clipboard/clipboard';
import Text from '../../rewind/src/components/Text';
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
import queue from '../../rewind/src/player/videoActions';
import * as sharedUrlsModule from '../../rewind/src/services/sharedUrls';
import Description from './album/Description';
const constants_DEVICE_WIDTH = constants.DEVICE_WIDTH;
interface State {
  albumImg: string;
  api: OnlineProvider;
  id: TrackId | null;
  data: TrackFields[];
  loaded: boolean;
  followed: boolean | null;
  title?: string;
  publishTime?: string | null;
  company?: string | null;
  description?: string | null;
  showModal: boolean;
  showElevation: boolean;
  duration?: number;
}
class AlbumPage extends React.PureComponent<
  Pick<ScreenProps<'AlbumPage'>, 'route'> & {navigation: Navigation},
  State
> {
  _list: SpringScrollView | null = null;
  _nativeOffset = {
    x: new ReactNative.Animated.Value(0),
    y: new ReactNative.Animated.Value(0),
  };
  getDurationSum = (e: TrackFields[]) => {
    const api = this.state.api;
    if (api == providers.netEase) {
      return e.reduce((acc, item) => acc + item.duration!, 0) / 1000;
    }
    if (api === providers.qqMusic) {
      return e.reduce((acc, item) => acc + item.interval!, 0);
    }
  };
  netEaseAlbum = async (id: TrackId) => {
    const response = await services.Netease.album(id);
    if (!utils.usable(response)) {
      return;
    }
    if (response.code !== 200) {
      toast(`${locales.ERROR} -> ${response.code}`);
      return;
    }
    const album = response.album;
    if (!album) throw new Error('专辑响应缺少专辑信息');
    const songs = response.songs || album.songs;
    if (songs) {
      this.setState({
        data: songs,
        loaded: true,
        id,
        publishTime: utils.timeFormatter.localeString(album.publishTime),
        company: album.company,
        description: album.description,
        duration: this.getDurationSum(songs),
      });
      await this.netEaseIsLikedAlbum();
    }
  };
  qqMusicAlbum = async (id: TrackId) => {
    const response = await services.QQMusic.album_song(id);
    if (!response) throw new Error('专辑响应缺少专辑信息');
    const {aDate, company, desc, list} = response;
    if (list) {
      this.setState({
        data: list,
        loaded: true,
        id,
        publishTime: aDate,
        company,
        description: desc,
        duration: this.getDurationSum(list),
      });
    }
  };
  getAlbum = (e: SearchEntity, t: OnlineProvider) => {
    if (e) {
      switch (t) {
        case providers.netEase: {
          const n = `${e.picUrl}?param=500y500`;
          this.setState({
            title: e.name,
            albumImg: n,
          });
          this.netEaseAlbum(e.id!).catch((error) => toast(errorMessage(error)));
          break;
        }
        case providers.qqMusic: {
          const i = e.albumMID || e.mid || e.albummid;
          const title = e.albumName || e.name || e.albumname;
          const l = `http://y.gtimg.cn/music/photo_new/T002R500x500M000${i}.jpg`;
          this.setState({
            title,
            albumImg: l,
          });
          this.qqMusicAlbum(i!).catch((error) => toast(errorMessage(error)));
        }
      }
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
    const item = data[0];
    playTracks({song: item, tracks: data, index: 0, api});
  };
  addToPlaylist = () => {
    const state = this.state;
    const {api, data} = state;
    insertTracks({tracks: data, api});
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
  onLikeAlbumImpl = () => {
    const state = this.state;
    const {api, followed, id} = state;
    switch (api) {
      case providers.netEase:
        this.setState({
          followed: !followed,
        });
        this.netEaseLikeAlbum(id!, !followed);
    }
    toast(!followed == true ? '已收藏。' : '取消收藏。');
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
  netEaseIsLikedAlbum = async () => {
    const response = await services.Netease.sublist_album({
      limit: 1000,
    });
    if (response?.code === 200 && Array.isArray(response.data)) {
      this.setState({
        followed: response.data.some((album) => album.id === this.state.id),
      });
    }
  };
  netEaseLikeAlbum = async (id: TrackId, like: boolean) => {
    const response = await services.Netease.sublist_album_add({
      id,
      op: like === true ? 'sub' : 'unsub',
    });
    if (utils.usable(response) && response.code !== 200) {
      toast(`${locales.ERROR} -> ${response.code}`);
    }
  };
  onTop = () => {
    this._list?.scrollTo({
      x: 0,
      y: 0,
    });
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
      t.singer = e.artists;
      t.duration = utils.timeFormatter.parseTime(e.duration! / 1000);
      t.alias = e.transNames?.[0];
      t.showMV = !!(e.mvid || e.mv);
    } else if (api === providers.qqMusic) {
      t.song = e.songname;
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
      <SongRow
        index={index}
        song={s.song}
        album={s.duration}
        singer={s.singer}
        onPress={function () {
          return playTracks({song: item, tracks: data, index, api});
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
    showElevation: true,
    duration: 0,
  };
  componentDidMount() {
    const params = this.props.route.params;
    if (params) {
      const {item, api} = params;
      if (isOnlineProvider(api)) {
        this.setState({
          api,
        });
        this.getAlbum(item, api);
      }
    }
  }
  componentWillUnmount() {
    this.setState({
      showElevation: false,
    });
  }
  render() {
    const state = this.state;
    const {
      followed,
      data,
      albumImg,
      publishTime,
      company,
      title,
      loaded,
      showModal,
      description,
      duration,
    } = state;
    return (
      <ReactNative.View style={E.container}>
        <components.Background />
        {loaded === false && (
          <components.Spinkit
            style={{
              paddingTop: constants_DEVICE_WIDTH,
              position: 'absolute',
              top: 0,
              bottom: 0,
              left: 0,
              right: 0,
            }}
          />
        )}
        <components.ParallaxScrollView
          onNativeContentOffsetExtract={this._nativeOffset}
          onRef={(t) => {
            return (this._list = t);
          }}
        >
          <components.ParallaxForeground
            img={albumImg}
            title={title}
            subtitle={[
              `${data.length} ${locales.SONG_COUNT} ｜ ${utils.timeFormatter.parseTime(duration)}`,
              `${publishTime}`,
            ]}
            animOffsetY={this._nativeOffset.y}
            onInfo={this.onDesc}
          />
          {data.map((item, index) =>
            React.cloneElement(
              this._renderItem({
                item,
                index,
              }),
              {
                key: item.id || index,
              },
            ),
          )}
          <components.EmptyFooter />
        </components.ParallaxScrollView>
        {!!showModal && (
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
        <ReactNative.View style={E.hoverArea}>
          <ReactNative.View style={E.hoverCon}>
            <ReactNative.TouchableOpacity onPress={this.onPlayAll}>
              {React.createElement(
                Text,
                {
                  style: {
                    color: '#000',
                    padding: 10,
                    fontWeight: 'bold',
                  },
                },
                '播放全部',
              )}
            </ReactNative.TouchableOpacity>
            <ReactNative.View
              style={{
                width: 1,
                height: 18,
                backgroundColor: '#000',
              }}
            />
            <ReactNative.TouchableOpacity
              style={{
                padding: 5,
              }}
              onPress={this.addToPlaylist}
            >
              <components.Icon name={icons.PLUS} color={'#000'} />
            </ReactNative.TouchableOpacity>
          </ReactNative.View>
        </ReactNative.View>
        <components.HeaderBar
          headerStyle={[E.header, utils.animInterpolate.forHeader(this._nativeOffset.y)]}
          title={title}
          goBack={this.goBack}
          onTop={this.onTop}
          rightIcon={() => {
            return (
              <OverflowMenu
                followed={!!followed}
                onLike={this.onLikeAlbum}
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
          bold={true}
          blur={true}
        />
      </ReactNative.View>
    );
  }
}
const E = ReactNative.StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    position: 'absolute',
    top: 0,
    zIndex: 10,
    paddingRight: 20,
  },
  hoverArea: {
    position: 'absolute',
    bottom: 36,
    alignSelf: 'center',
  },
  hoverCon: {
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderRadius: 100,
    elevation: 2,
  },
});
export default AlbumPage;

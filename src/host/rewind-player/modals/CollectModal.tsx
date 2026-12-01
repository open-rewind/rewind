import {subscribeModal} from '../../shared/rewind-ui/modals/commands';
import {toast} from '../../shared/rewind-ui/native/toast';
import Text from '../../shared/rewind-ui/components/Text';
import * as React from 'react';
import * as ReactNative from 'react-native';
import FadingEdge from '../../shared/rewind-ui/components/FadingEdge';
import * as reactNativeSpringScrollview from '../../shared/rewind-ui/components/Scrolling';
import * as components from '../../shared/rewind-ui/components/index';
import providers from '../../shared/catalog-ui/services/providers';
import locales from '../../shared/rewind-ui/locales/index';
import playlistFiles from '../../shared/rewind-ui/storage/playlistFiles';
import * as services from '../../shared/catalog-ui/services/index';
import * as utils from '../../shared/rewind-ui/utils/index';
import '../../shared/rewind-ui/utils/types';
import users from '../../shared/catalog-ui/storage/users';
import CustomPlaylistHeader from '../../playlists/rewind/CustomPlaylistHeader';
import PlaylistChoice from '../../shared/catalog-ui/playlists/PlaylistChoice';
import {formatPlaylist} from '../../shared/catalog-ui/services/playlistInfo';
import {getApi} from '../../shared/catalog-ui/services/trackFields';
import {onlineCollection, addToLocalPlaylist} from './collectionActions';
import {platformCatalog} from './trackCapabilities';
import {errorMessage} from '../../shared/rewind-ui/utils/types';
import type {Provider} from '../../shared/catalog-ui/services/providers';
import type {TrackFields, TrackId} from '../../shared/catalog-ui/services/track';
import type {Playlist, CustomPlaylist} from '../../shared/rewind-ui/storage/models';
import type {Subscription} from '../../shared/rewind-ui/events/Emitter';
import {ReducedMotionContext} from '../../shared/rewind-ui/theme/motion';
import {getConsumerSignal} from '../../shared/rewind-ui/runtime';
interface State {
  api: Provider | null;
  data: TrackFields[];
  songItem: TrackFields | null;
  playlist: Playlist[];
  locals: CustomPlaylist[];
  mainModalShow: boolean;
  collecting: boolean;
}
class CollectModal extends React.PureComponent<Record<string, never>, State> {
  static contextType = ReducedMotionContext;
  context = false;
  collecting = false;
  disposed = false;
  sub?: Subscription;
  requestId = 0;
  _scrollView: reactNativeSpringScrollview.SpringScrollView | null = null;
  state: State = {
    collecting: false,
    api: null,
    songItem: null,
    data: [],
    playlist: [],
    locals: [],
    mainModalShow: false,
  };
  loadPlaylists = async (api: Provider, tracks: TrackFields[]) => {
    const request = ++this.requestId;
    try {
      const local = await playlistFiles.getPlaylist();
      if (request !== this.requestId) return;
      this.setState({locals: local.playlists, playlist: []});
      const online = onlineCollection(tracks, api);
      if (!online) return;
      platformCatalog(online);
      const stored = await users.getUserPlayList();
      if (request !== this.requestId) return;
      platformCatalog(online);
      this.setState({
        playlist: stored?.[online] || [],
      });
    } catch (error) {
      if (request === this.requestId) toast('读取歌单失败：' + errorMessage(error));
    }
  };
  onClosed = () => {
    this.requestId++;
    this.setState({
      api: null,
      songItem: null,
      data: [],
      mainModalShow: false,
      playlist: [],
      locals: [],
    });
  };
  onTop = () => {
    this._scrollView?.scrollToBegin();
  };
  _renderItem = ({item}: {item: Playlist}) => {
    const a = formatPlaylist(item, this.state.api!);
    return (
      <CustomPlaylistHeader
        title={a.title}
        img={a.img}
        onPress={() => {
          return this.onCollect(item);
        }}
        trackCount={a.trackCount}
      />
    );
  };
  onLocalCollect = async (index: number) => {
    if (this.collecting) return;
    this.collecting = true;
    this.setState({collecting: true});
    const request = this.requestId;
    try {
      const {api, data, songItem} = this.state;
      if (!api) throw new Error('未选择歌曲来源');
      const additions = songItem ? [songItem] : data;
      if (!additions?.length) {
        return;
      }
      const current = await playlistFiles.getPlaylist();
      await playlistFiles.toPlaylist(
        addToLocalPlaylist(current, index, additions, api),
        additions.map((track) => ({...track, api: getApi(track, api)})),
      );
      if (request === this.requestId) this.onClosed();
    } catch (error) {
      if (request === this.requestId) toast(`收藏失败：${errorMessage(error)}`);
    } finally {
      this.collecting = false;
      if (!this.disposed) this.setState({collecting: false});
    }
  };
  onCollect = async (playlist: Playlist) => {
    if (this.collecting) return;
    this.collecting = true;
    this.setState({collecting: true});
    const request = this.requestId;
    let collected = 0;
    let total = 0;
    try {
      const {songItem, api, data} = this.state;
      const tracks = data.length ? data : songItem ? [songItem] : [];
      if (!tracks.length) throw new Error('未选择歌曲');
      const online = api && onlineCollection(tracks, api);
      if (!online) throw new Error('这些歌曲不能收藏到同一个平台歌单');
      const catalog = platformCatalog(online);
      total = tracks.length;
      if (online === providers.netEase) {
        if (playlist.id == null) throw new Error('歌单缺少标识');
        await this.collectToNetease(
          playlist.id,
          tracks.map((song) => {
            const id = song.sourceRef?.trackId ?? song.id;
            if (id == null) throw new Error('歌曲缺少标识');
            return id;
          }),
        );
      } else if (online === providers.qqMusic && catalog.kind === 'qqmusic') {
        const catalogApi = catalog.api.withSignal(getConsumerSignal());
        const account = await catalogApi.getSession();
        if (!account.musicKey) {
          throw new Error('请先登录 QQ 音乐');
        }
        const mids = tracks.map((song) => {
          const mid = song.sourceRef?.trackId ?? song.songmid ?? song.mid;
          if (!mid) throw new Error('QQ 音乐歌曲缺少标识');
          return mid;
        });
        const liked = playlist.title === '我喜欢' || playlist.title === '喜欢';
        if (!liked && playlist.dirid == null) throw new Error('歌单缺少目录标识');
        for (const songmid of mids) {
          if (platformCatalog(online) !== catalog) throw new Error('音源已变更，请重新收藏');
          const current = await catalogApi.getSession();
          if (current.musicId !== account.musicId || current.musicKey !== account.musicKey)
            throw new Error('QQ 音乐账号已切换，请重新收藏');
          const response = liked
            ? await catalogApi.like({
                songmid,
                qq: account.musicId,
                cookies: account.cookies,
              })
            : await catalogApi.addToDir({
                songmid,
                dirid: playlist.dirid!,
                qq: account.musicId,
                cookies: account.cookies,
              });
          if (response?.code !== 0 && response?.title !== locales.COLLECT_SUCCESS) {
            throw new Error(locales.COLLECT_FAILED);
          }
          collected++;
        }
      } else throw new Error('该来源不能收藏到在线歌单');
      if (request === this.requestId) this.onClosed();
    } catch (error) {
      if (request === this.requestId)
        toast(
          `收藏失败${collected ? `（已完成 ${collected}/${total}）` : ''}：${errorMessage(error)}`,
        );
    } finally {
      this.collecting = false;
      if (!this.disposed) this.setState({collecting: false});
    }
  };
  collectToNetease = async (pid: TrackId, tracks: TrackId[]) => {
    const response = await services.Netease.playlist_tracks({
      pid,
      tracks,
    });
    if (!utils.usable(response)) {
      throw new Error(locales.COLLECT_FAILED);
    }
    if (response.code === 301) {
      throw new Error(locales.NETEASE_NOT_LOGIN);
    }
    if (response.code === 502) {
      toast(locales.COLLECT_DUPLICATE);
      return;
    }
    if (response.code !== 200) {
      throw new Error(`${locales.COLLECT_FAILED} (${response.code})`);
    }
    await users.removeNetEasePlaylistCache(pid);
  };
  componentDidMount() {
    this.sub = subscribeModal('CollectModal', ({api, song, data}) => {
      if (api) {
        const tracks = song ? [song] : (data ?? []);
        const provider = song ? getApi(song, api) : (onlineCollection(tracks, api) ?? api);
        this.setState({
          api: provider,
          mainModalShow: true,
          songItem: song || null,
          data: data || [],
          playlist: [],
          locals: [],
        });
        void this.loadPlaylists(provider, tracks);
      }
    });
  }
  componentWillUnmount() {
    this.disposed = true;
    this.requestId++;
    this.sub?.remove();
  }
  render() {
    const state = this.state;
    const {playlist, locals} = state;
    return (
      <ReactNative.Modal
        animationType={this.context ? 'none' : 'fade'}
        transparent={true}
        onRequestClose={this.onClosed}
        visible={this.state.mainModalShow}
      >
        <ReactNative.View style={q.container}>
          <components.Background
            imageStyle={{
              opacity: 0.5,
            }}
          />
          <ReactNative.TouchableWithoutFeedback onPress={this.onClosed}>
            <ReactNative.View style={[ReactNative.StyleSheet.absoluteFill]} />
          </ReactNative.TouchableWithoutFeedback>
          <PlaylistChoice onPress={this.onTop} content={locales.ADD_TO_MIX} />
          {state.collecting && (
            <ReactNative.ActivityIndicator
              color="#fff"
              accessibilityLabel="正在收藏"
              style={{marginBottom: 12}}
            />
          )}
          <FadingEdge top={30}>
            <reactNativeSpringScrollview.SpringScrollView
              ref={(t) => {
                this._scrollView = t;
              }}
            >
              <React.Fragment>
                {locals.map((t, a) => (
                  <CustomPlaylistHeader
                    key={a}
                    title={t.title}
                    img={t.img}
                    onPress={() => {
                      return this.onLocalCollect(a);
                    }}
                    trackCount={t.tracks.length}
                  />
                ))}
              </React.Fragment>
              {playlist.map((item) =>
                this._renderItem({
                  item,
                }),
              )}
              <ReactNative.View style={q.footer} />
            </reactNativeSpringScrollview.SpringScrollView>
          </FadingEdge>
          {locals.length < 1 && playlist.length < 1 && (
            <ReactNative.View style={q.null}>
              <Text
                style={[
                  q.text,
                  {
                    textAlign: 'center',
                    opacity: 0.8,
                  },
                ]}
              >
                {'空'}
                {'\n'}
                {'Null'}
              </Text>
            </ReactNative.View>
          )}
        </ReactNative.View>
      </ReactNative.Modal>
    );
  }
}
const q = ReactNative.StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
    alignItems: 'center',
  },
  text: {
    fontSize: 16,
  },
  null: {
    height: '100%',
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: {
    height: 50,
  },
});
export default CollectModal;

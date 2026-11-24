import {playTracks} from '../../shared/rewind-ui/player/commands';
import {closeNowPlaying, subscribeModal} from '../../shared/rewind-ui/modals/commands';
import {toast} from '../../shared/rewind-ui/native/toast';
import * as React from 'react';
import * as ReactNative from 'react-native';
import FadingEdge from '../../shared/rewind-ui/components/FadingEdge';
import * as reactNativeSpringScrollview from '../../shared/rewind-ui/components/Scrolling';
import * as components from '../../shared/rewind-ui/components/index';
import providers from '../../shared/catalog-ui/services/providers';
import locales from '../../shared/rewind-ui/locales/index';
import * as services from '../../shared/catalog-ui/services/index';
import * as utils from '../../shared/rewind-ui/utils/index';
import '../../shared/rewind-ui/utils/types';
import * as trackInfo from '../../shared/catalog-ui/services/trackInfo';
import users from '../../shared/catalog-ui/storage/users';
import CustomPlaylistHeader from '../../playlists/rewind/CustomPlaylistHeader';
import PlaylistChoice from '../../shared/catalog-ui/playlists/PlaylistChoice';
import {formatPlaylist} from '../../shared/catalog-ui/services/playlistInfo';
import {errorMessage} from '../../shared/rewind-ui/utils/types';
import type {Provider} from '../../shared/catalog-ui/services/providers';
import type {TrackFields, TrackId, ArtworkSize} from '../../shared/catalog-ui/services/track';
import type {Playlist} from '../../shared/rewind-ui/storage/models';
import type {Subscription} from '../../shared/rewind-ui/events/Emitter';
class ChangePlaylistModal extends React.PureComponent<
  {songItem: TrackFields | null},
  {playlist: Playlist[]; modalVisible: boolean; loaded: boolean}
> {
  sub?: Subscription;
  requestId = 0;
  _scrollView: reactNativeSpringScrollview.SpringScrollView | null = null;
  state = {
    loaded: false,
    playlist: [],
    modalVisible: false,
  };
  closePickPlaylistModal = () => {
    this.requestId++;
    this.setState({
      modalVisible: false,
      playlist: [],
    });
  };
  songName = function (e: TrackFields | null, t: ArtworkSize = 'big') {
    if (e) {
      return trackInfo.extractFullInfo(e, t);
    }
    return null;
  };
  getPlaylist = async () => {
    const request = ++this.requestId;
    try {
      const stored = await users.getUserPlayList();
      const playlist: Playlist[] = [];
      for (const api of [providers.netEase, providers.qqMusic]) {
        for (const item of stored?.[api] || []) {
          playlist.push({
            ...item,
            api,
          });
        }
      }
      if (request !== this.requestId) return;
      this.setState({
        playlist,
        loaded: true,
      });
    } catch (error) {
      if (request === this.requestId) {
        this.setState({loaded: true});
        toast(errorMessage(error));
      }
    }
  };
  onTop = () => {
    this._scrollView?.scrollToBegin();
  };
  _renderItem = ({item}: {item: Playlist}) => {
    const l = formatPlaylist(item, item.api!);
    return (
      <CustomPlaylistHeader
        title={l.title}
        img={l.img}
        onPress={() => {
          return this.onChangePlaylist(item);
        }}
        trackCount={l.trackCount}
      />
    );
  };
  onChangePlaylist = (e: Playlist) => {
    switch (e.api) {
      case providers.netEase: {
        const t = e.id;
        if (t == null) throw new Error('歌单缺少标识');
        this.getNeteasePlayListDetail(t);
        break;
      }
      case providers.qqMusic: {
        const l = e.id || e.dissid;
        if (l == null) throw new Error('歌单缺少标识');
        this.getQQMusicPlayListDetail(l);
      }
    }
  };
  getQQMusicPlayListDetail = async (id: TrackId) => {
    const request = this.requestId;
    try {
      const session = await services.QQMusic.getSession();
      const playlists = await services.QQMusic.disslist({
        id,
        qq: session.musicKey ? session.musicId : undefined,
      });
      if (request !== this.requestId) return;
      if (!playlists?.[0]?.songlist) throw new Error(locales.PLAYLIST_FETCH_FAILED);
      this.qqMusicPlaylistPlay(playlists[0].songlist);
    } catch (error) {
      if (request === this.requestId) toast('歌单加载失败：' + errorMessage(error));
    }
  };
  qqMusicPlaylistPlay = (data: TrackFields[]) => {
    this.emit({
      data,
      api: providers.qqMusic,
    });
  };
  getNeteasePlayListDetail = async (id: TrackId) => {
    const request = this.requestId;
    try {
      const response = await services.Netease.playlist_detail(id);
      if (request !== this.requestId) return;
      if (response.code === 200 && response.playlist?.tracks) {
        this.emit({
          data: response.playlist.tracks,
          api: providers.netEase,
        });
      } else throw new Error(response.message || locales.PLAYLIST_FETCH_FAILED);
    } catch (error) {
      if (request === this.requestId) toast('歌单加载失败：' + errorMessage(error));
    }
  };
  emit = ({api, data}: {api: Provider; data: TrackFields[]}) => {
    if (!data.length) throw new Error('歌单为空');
    const index = utils.random.getInt(0, data.length);
    playTracks({song: data[index], tracks: data, index, api, type: 'ChangePlaylist'});
    this.closePickPlaylistModal();
    closeNowPlaying();
  };
  componentDidMount() {
    this.sub = subscribeModal('ChangePlaylist', () => {
      this.setState({
        modalVisible: true,
        loaded: false,
      });
      this.getPlaylist();
    });
  }
  componentWillUnmount() {
    this.requestId++;
    this.sub?.remove();
  }
  render() {
    const songItem = this.props.songItem;
    const state = this.state;
    const {playlist, modalVisible} = state;
    const c = this.songName(songItem, 'small');
    return (
      <ReactNative.Modal
        animationType={'fade'}
        onRequestClose={this.closePickPlaylistModal}
        visible={modalVisible}
      >
        <ReactNative.View
          style={{
            flex: 1,
            alignItems: 'center',
          }}
        >
          <components.Background coverUrl={c?.img} blur={true} />
          <ReactNative.TouchableWithoutFeedback onPress={this.closePickPlaylistModal}>
            <ReactNative.View style={ReactNative.StyleSheet.absoluteFill} />
          </ReactNative.TouchableWithoutFeedback>
          <PlaylistChoice onPress={this.onTop} content={locales.TOGGLE_MIX} />
          <FadingEdge top={30}>
            <reactNativeSpringScrollview.SpringScrollView
              ref={(t) => {
                this._scrollView = t;
              }}
            >
              {playlist?.length > 0 ? (
                playlist.map((item) =>
                  this._renderItem({
                    item,
                  }),
                )
              ) : this.state.loaded ? (
                <ReactNative.View />
              ) : (
                <components.Spinkit />
              )}
              <components.EmptyFooter />
            </reactNativeSpringScrollview.SpringScrollView>
          </FadingEdge>
        </ReactNative.View>
      </ReactNative.Modal>
    );
  }
}
export default ChangePlaylistModal;

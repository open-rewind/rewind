import {showTrackDetails} from '../../shared/rewind-ui/modals/commands';
import {insertTracks, playTracks} from '../../shared/rewind-ui/player/commands';
import SongRow from '../../shared/rewind-ui/features/tracks/SongRow';
import {toast} from '../../shared/rewind-ui/native/toast';
import * as immer from 'immer';
import * as React from 'react';
import * as ReactNative from 'react-native';
import * as reactNativeLargelist from '../../shared/rewind-ui/components/Scrolling';
import * as components from '../../shared/rewind-ui/components/index';
import * as modals from '../../shared/rewind-ui/modals/index';
import * as constants from '../../shared/rewind-ui/theme/constants';
import locales from '../../shared/rewind-ui/locales/index';
import * as utils from '../../shared/rewind-ui/utils/index';
import * as trackInfo from '../../shared/catalog-ui/services/trackInfo';
import playlistFiles from '../../shared/rewind-ui/storage/playlistFiles';
import PlaylistForeground from '../../shared/catalog-ui/playlists/PlaylistForeground';
import type {ScreenProps, Navigation} from '../../shared/rewind-ui/navigation/types';
import type {TrackFields} from '../../shared/catalog-ui/services/track';
import type {Provider} from '../../shared/catalog-ui/services/providers';
import {errorMessage} from '../../shared/rewind-ui/utils/types';
const constants_DEVICE_WIDTH = constants.DEVICE_WIDTH;
interface State {
  title: string;
  playlistIndex: number | null;
  playlist: TrackFields[];
  oriList: TrackFields[];
  loading: boolean;
  searching: boolean;
  showList: boolean;
  showModal: boolean;
  showRestore: boolean;
  showHeader: boolean;
  subscribed: boolean;
  showMult: boolean;
  index?: number | null;
  name?: string;
}
class CustomPlaylist extends React.PureComponent<
  Pick<ScreenProps<'CustomPlaylist'>, 'route'> & {navigation: Navigation},
  State
> {
  _list: reactNativeLargelist.LargeList<TrackFields> | null = null;
  _nativeOffset = {
    x: new ReactNative.Animated.Value(0),
    y: new ReactNative.Animated.Value(0),
  };
  onDeleteCustom = async (selected: TrackFields[]) => {
    const keys = new Set(selected.map((song) => trackInfo.getTrackKey(song)));
    const tracks = this.state.oriList.filter((song) => !keys.has(trackInfo.getTrackKey(song)));
    await this.updatePlaylist(tracks);
    this.setState({
      playlist: tracks,
      oriList: tracks,
    });
  };
  updatePlaylist = async (tracks: TrackFields[]) => {
    const current = await playlistFiles.getPlaylist();
    const playlists = immer.produce(current.playlists, (draft) => {
      draft[this.state.playlistIndex!].tracks = tracks;
    });
    await playlistFiles.toPlaylist({
      ...current,
      playlists,
    });
  };
  _renderIndexPath = ({row}: {row: number}) => {
    const playlist = this.state.playlist;
    return this._renderItem({
      item: playlist[row],
      index: row,
    });
  };
  _renderItem = ({item, index}: {item: TrackFields; index: number}) => {
    const l = trackInfo.extractFullInfo(item);
    return (
      <SongRow
        index={index}
        song={l.song}
        singer={l.singer}
        album={l.album}
        onLongPress={() => {
          return this.alertDeleteItem(index);
        }}
        onPress={() => {
          return this.playMusic(item, index, item.api);
        }}
        detail={function () {
          return showTrackDetails({song: item, index, api: item.api});
        }}
        addToQueue={function () {
          return insertTracks({tracks: [item], api: item.api});
        }}
      />
    );
  };
  alertDeleteItem = (e: number) => {
    ReactNative.Alert.alert(locales.DELETE_THIS_SONG, locales.CAN_NOT_RECOVER, [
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
          return this.deleteItem(e);
        },
      },
    ]);
  };
  deleteItem = async (index: number) => {
    const tracks = this.state.playlist.filter((song, i) => i !== index);
    try {
      await this.updatePlaylist(tracks);
      this.setState({
        playlist: tracks,
        oriList: tracks,
      });
    } catch (error) {
      toast(`保存歌单失败：${errorMessage(error)}`);
    }
  };
  searchSong = (e: string) => {
    const oriList = this.state.oriList;
    if (oriList) {
      const playlist = utils.filterHelper.quickSearch(oriList, e);
      this.setState({
        playlist,
        searching: e !== '',
        index: null,
        showRestore: e !== '',
      });
    }
  };
  onTop = () => {
    this._list?.scrollTo({
      x: 0,
      y: 0,
    });
  };
  onScroll = (e: ReactNative.NativeSyntheticEvent<ReactNative.NativeScrollEvent>) => {
    const t = e.nativeEvent.contentOffset.y;
    const n = constants_DEVICE_WIDTH - 100;
    if (t < n) {
      this.setState({
        showHeader: false,
        title: locales.MIX,
      });
    } else if (t > n) {
      this.setState({
        showHeader: true,
        title: this.state.name!,
      });
    }
  };
  playMusic = (item: TrackFields, t: number, api?: Provider) => {
    const state = this.state;
    const {searching, playlist} = state;
    let index = t;
    if (searching === true) {
      playlist.filter((t, a) => {
        if (t.id === item.id) {
          index = a;
        }
      });
    }
    this.setState({
      index,
    });
    playTracks({song: item, tracks: playlist, index, api});
  };
  goBack = () => {
    this.props.navigation.goBack();
  };
  state: State = {
    title: locales.MIX,
    playlistIndex: null,
    playlist: [],
    oriList: [],
    loading: true,
    searching: false,
    showList: true,
    showModal: false,
    showRestore: false,
    showHeader: false,
    subscribed: false,
    showMult: false,
  };
  componentDidMount() {
    const params = this.props.route.params;
    const {playlist, index} = params;
    const playlist_tracks = playlist.tracks;
    this.setState({
      playlistIndex: index,
      playlist: playlist_tracks,
      oriList: playlist_tracks,
      name: playlist.title,
      loading: false,
    });
  }
  render() {
    const img = this.props.route.params.playlist.img;
    return (
      <ReactNative.View style={x.container}>
        <components.Background />
        <reactNativeLargelist.LargeList
          ref={(t) => {
            this._list = t;
          }}
          data={[
            {
              items: this.state.playlist,
            },
          ]}
          heightForIndexPath={function () {
            return constants.ITEM_HEIGHT;
          }}
          renderIndexPath={this._renderIndexPath}
          renderHeader={() => {
            return (
              <ReactNative.View>
                <PlaylistForeground
                  coverImgUrl={img}
                  onMult={() => {
                    return this.setState({
                      showMult: true,
                    });
                  }}
                  disabledLastPlayedSong={true}
                />
              </ReactNative.View>
            );
          }}
          onScroll={this.onScroll}
          onNativeContentOffsetExtract={this._nativeOffset}
        />
        <components.HeaderBar
          headerStyle={x.header}
          title={this.state.title}
          goBack={this.goBack}
          onTop={this.onTop}
          textInput={!this.state.loading}
          onChangeText={(t) => {
            return this.searchSong(t);
          }}
          opacity={this._nativeOffset.y.interpolate({
            inputRange: [0, constants_DEVICE_WIDTH - 100],
            outputRange: [0, 1],
            extrapolate: 'clamp',
          })}
          blur={true}
          bold={true}
        />
        <modals.MultiplySelectModal
          visible={this.state.showMult}
          onClose={() => {
            return this.setState({
              showMult: false,
            });
          }}
          data={this.state.playlist}
          api={'local'}
          isCustom={true}
          onDeleteCustom={this.onDeleteCustom}
        />
      </ReactNative.View>
    );
  }
}
const x = ReactNative.StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    position: 'absolute',
    top: 0,
  },
});
export default CustomPlaylist;

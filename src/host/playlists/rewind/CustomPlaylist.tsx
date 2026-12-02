import {showTrackDetails} from '../../shared/rewind-ui/modals/commands';
import {insertTracks, playTracks} from '../../shared/rewind-ui/player/commands';
import SongRow from '../../shared/rewind-ui/features/tracks/SongRow';
import {toast} from '../../shared/rewind-ui/native/toast';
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
import {CollectionSurface} from '../../shared/catalog-ui/CollectionHeader';
import type {ScreenProps, Navigation} from '../../shared/rewind-ui/navigation/types';
import type {TrackFields} from '../../shared/catalog-ui/services/track';
import type {Provider} from '../../shared/catalog-ui/services/providers';
import {errorMessage} from '../../shared/rewind-ui/utils/types';
import {emitter} from '../../shared/rewind-ui/events';
import {sourceIds} from '../../shared/catalog-ui/services/sourceIds';
import {getContext} from '../../shared/rewind-ui/runtime';
import {fromTrack} from '../../shared/catalog-ui/services/cordisTracks';
interface State {
  playlist: TrackFields[];
  oriList: TrackFields[];
  loading: boolean;
  searching: boolean;
  showList: boolean;
  showModal: boolean;
  showRestore: boolean;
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
  private query = '';
  private unsubscribe?: () => void;
  onDeleteCustom = async (selected: TrackFields[]) => {
    const tracks = await playlistFiles.removeTracks(this.props.route.params.playlist.id, selected);
    this.setState({
      playlist: this.query ? utils.filterHelper.quickSearch(tracks, this.query) : tracks,
      oriList: tracks,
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
          return this.alertDeleteItem(item);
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
  alertDeleteItem = (item: TrackFields) => {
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
          return this.deleteItem(item);
        },
      },
    ]);
  };
  deleteItem = async (item: TrackFields) => {
    try {
      await this.onDeleteCustom([item]);
    } catch (error) {
      toast(`保存歌单失败：${errorMessage(error)}`);
    }
  };
  searchSong = (e: string) => {
    this.query = e;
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
    playlist: [],
    oriList: [],
    loading: true,
    searching: false,
    showList: true,
    showModal: false,
    showRestore: false,
    subscribed: false,
    showMult: false,
  };
  componentDidMount() {
    const params = this.props.route.params;
    const {playlist} = params;
    this.unsubscribe = emitter.addListener('SourcePlaylistChanged', ({sourceId, playlistId}) => {
      if (sourceId !== sourceIds.local || playlistId !== playlist.id) return;
      const current = getContext()
        .playlists.snapshot()
        .find((entry) => entry.id === playlist.id);
      if (!current) return;
      const tracks = current.tracks.map(fromTrack);
      this.setState({
        oriList: tracks,
        playlist: this.query ? utils.filterHelper.quickSearch(tracks, this.query) : tracks,
      });
    }).remove;
    const playlist_tracks = playlist.tracks;
    this.setState({
      playlist: playlist_tracks,
      oriList: playlist_tracks,
      name: playlist.title,
      loading: false,
    });
  }
  componentWillUnmount() {
    this.unsubscribe?.();
  }
  render() {
    const img = this.props.route.params.playlist.img;
    return (
      <CollectionSurface artwork={img}>
        {(colors) => (
          <components.PageContainer
            headerStyle={{backgroundColor: colors.top, borderBottomWidth: 0}}
            title={locales.MIX}
            goBack={this.goBack}
            onTop={this.onTop}
            textInput={!this.state.loading}
            onChangeText={this.searchSong}
          >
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
                  <PlaylistForeground
                    colors={colors}
                    coverImgUrl={img}
                    name={this.state.name}
                    trackCount={this.state.oriList.length}
                    onMult={() => this.setState({showMult: true})}
                    disabledLastPlayedSong
                  />
                );
              }}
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
          </components.PageContainer>
        )}
      </CollectionSurface>
    );
  }
}
export default CustomPlaylist;

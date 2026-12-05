import {subscribePlaybackEvent} from '../rewind-ui/player/commands';
import {showTrackDetails} from '../rewind-ui/modals/commands';
import {SwipeTrackRow} from '../rewind-ui/features/tracks/SwipeTrackRow';
import type {ScreenProps, PlaylistParams, Navigation} from '../rewind-ui/navigation/types';
import type {TrackFields, TrackId} from './services/track';
import type {Provider} from './services/providers';
import type {Playlist as PlaylistModel} from '../rewind-ui/storage/models';
import type {PlaylistActionContext, PlaylistData} from './playlists/actions';
import type {Subscription} from '../rewind-ui/events/Emitter';
import {errorMessage} from '../rewind-ui/utils/types';
import {toast} from '../rewind-ui/native/toast';
import Clipboard from '@react-native-clipboard/clipboard';
import users from './storage/users';
import * as React from 'react';
import * as ReactNative from 'react-native';
import * as reactNativeLargelist from '../rewind-ui/components/Scrolling';
import * as components from '../rewind-ui/components/index';
import * as modals from '../rewind-ui/modals/index';
import PlaylistTabs from './playlists/PlaylistTabs';
import PlaylistForeground from './playlists/PlaylistForeground';
import {CollectionSurface} from './CollectionHeader';
import {neteaseArtwork} from './services/netease/artwork';
import providers, {isOnlineProvider} from './services/providers';
import {offerPlatformPage} from './platformPage';
import {sourceIds} from './services/sourceIds';
import {toTrack} from './services/cordisTracks';
import {getApi} from './services/trackFields';
import * as constants from '../rewind-ui/theme/constants';
import names from '../rewind-ui/events/names';
import locales from '../rewind-ui/locales/index';
import * as events from '../rewind-ui/events/index';
import * as utils from '../rewind-ui/utils/index';
import {getContext} from '../rewind-ui/runtime';
import lastSong from '../rewind-ui/storage/lastSong';
import * as sortModes from './playlists/sortModes';
import actions from './playlists/actions';
import TrackListPlaceholder from '../rewind-ui/components/TrackListPlaceholder';
import Text from '../rewind-ui/components/Text';
type PlaylistBase = PlaylistActionContext['state'];
interface State extends PlaylistBase {
  heartPending: boolean;
  subscribePending: boolean;
  loadError: string | null;
  loading: boolean;
  index: number | null;
  showList: boolean;
  showMult: boolean;
  subscribed: boolean;
  userId?: TrackId;
  searchText: string | null;
  trackCount?: number;
  orderText?: string;
  sortMode: keyof typeof sortModes.sortModeMap;
  lastPlayedSong: TrackFields | null;
  playingIndex: number;
  isCreatedByMe: boolean;
  isTopList: boolean;
  playlistIndex?: number;
  coverImgUrl?: string;
  name?: string;
  id?: TrackId;
  creator?: PlaylistModel['creator'];
}
class Playlist extends React.PureComponent<
  Pick<ScreenProps<'Playlist'>, 'route'> & {navigation: Navigation},
  State
> {
  active = false;
  heartBusy = false;
  subscribeBusy = false;
  loadRequest = 0;
  localMatchRequest?: AbortController;
  networkLoaded = false;
  _list: reactNativeLargelist.LargeList<TrackFields> | null = null;
  private readonly lifetime = new AbortController();
  playlistSub?: Subscription;
  playerSub!: Subscription;
  headerHeight = 0;
  state: State = {
    heartPending: false,
    subscribePending: false,
    loadError: null,
    playlist: [],
    playlistId: null,
    oriList: [],
    loading: true,
    searching: false,
    index: null,
    showList: true,
    showMult: false,
    showRestore: false,
    subscribed: true,
    userId: 0,
    searchText: '',
    api: this.props.route.params.api,
    trackCount: undefined,
    orderText: '',
    heartMode: true,
    sortMode: 'time',
    lastPlayedSong: null,
    playingIndex: -1,
    isCreatedByMe: false,
    isTopList: false,
  };
  loadLastPlayedSong = async (api: Provider, tracks: TrackFields[]) => {
    const song = await lastSong.get(api);
    if (
      this.active &&
      this.state.oriList === tracks &&
      song &&
      tracks.some((item) => item.id === song.id)
    ) {
      this.setState({
        lastPlayedSong: song,
      });
    }
  };
  collectPlaylistOrder = () => {
    const state = this.state;
    const {playlistIndex, api} = state;
    if (playlistIndex) {
      events.emitter.emit(names.PlaylistSetOrder, {
        index: playlistIndex,
        api,
      });
    }
  };
  switchPlaylist = (e: PlaylistParams) => {
    let trackCount;
    let coverImgUrl;
    let s;
    let i;
    let creator;
    const {api, index, subscribed, playlist} = e;
    if (api === providers.netEase) {
      trackCount = playlist.trackCount;
      coverImgUrl = playlist.coverImgUrl || playlist.picUrl || undefined;
      s = playlist.name;
      i = playlist.id;
      creator = playlist.creator;
    } else if (api === providers.qqMusic) {
      coverImgUrl = playlist.picurl || playlist.imgurl;
      s = playlist.title || playlist.dissname;
      trackCount = playlist.trackCount;
      i = playlist.dissid || playlist.id;
    }
    this.setState({
      api,
      playlistIndex: index,
      subscribed: this.state.playlistId === i ? this.state.subscribed : !!subscribed,
      isTopList: this.getIsTopList(e.playlist),
      coverImgUrl,
      name: s,
      trackCount,
      id: i,
      creator,
      isCreatedByMe: api === providers.netEase && this.getIsCreatedByMe(e.userId, playlist),
    });
    switch (api) {
      case providers.netEase:
        this.netEaseStorageList(e.playlist?.id);
        this.switchNetease(e);
        break;
      case providers.qqMusic:
        this.switchQQMusic(e);
    }
  };
  switchNetease = async ({playlist, userId}: PlaylistParams) => {
    if (!playlist.id) {
      return;
    }
    const request = ++this.loadRequest;
    this.setState({loading: !this.state.playlist.length, loadError: null});
    try {
      const data = await actions.getFromNetease(playlist.id);
      if (!data || !this.active || request !== this.loadRequest) {
        return;
      }
      this.networkLoaded = true;
      this.setData(data);
      this.setState({
        userId,
        subscribed: data.subscribed ?? this.state.subscribed,
        isCreatedByMe: this.getIsCreatedByMe(userId, playlist),
      });
      await this.loadMoreThanThousands(data.moreFunc, request);
    } catch (error) {
      if (this.active && request === this.loadRequest)
        this.setState({loading: false, loadError: errorMessage(error)});
    } finally {
      if (this.active && request === this.loadRequest) this._list?.endRefresh();
    }
  };
  loadMoreThanThousands = async (more: PlaylistData['moreFunc'], request = this.loadRequest) => {
    if (!more) {
      return;
    }
    const response = await more();
    if (this.active && request === this.loadRequest && response?.songs?.length) {
      const songs = response.songs;
      this.setState((previous) => {
        const tracks = [...previous.oriList, ...songs];
        return {
          oriList: tracks,
          playlist: tracks,
        };
      });
    }
  };
  getIsTopList = function (e?: PlaylistModel) {
    if (!e) {
      return false;
    }
    const {name, title, dissname} = e;
    return (name || title || dissname)!.includes('榜');
  };
  getIsCreatedByMe = function (accountId: TrackId | undefined, playlist: PlaylistModel) {
    const ownerId = playlist.userId ?? playlist.creator?.userId;
    return accountId != null && ownerId != null && String(accountId) === String(ownerId);
  };
  switchQQMusic = async ({playlist}: PlaylistParams) => {
    const id = playlist.id || playlist.dissid;
    if (!id) {
      return;
    }
    const request = ++this.loadRequest;
    this.setState({loading: !this.state.playlist.length, loadError: null});
    try {
      const data = await actions.getFromQQMusic(id);
      if (data && this.active && request === this.loadRequest) {
        this.setData(data);
        const playlists = getContext().sources.get(sourceIds.qqMusic)?.playlists;
        if (playlists) {
          const items = await playlists.list({signal: this.lifetime.signal});
          const item = items.find((entry) => entry.id === String(id));
          if (this.active && request === this.loadRequest)
            this.setState({subscribed: !!item, isCreatedByMe: item?.writable !== undefined});
        }
      }
    } catch (error) {
      if (this.active && request === this.loadRequest)
        this.setState({loading: false, loadError: errorMessage(error)});
    } finally {
      if (this.active && request === this.loadRequest) this._list?.endRefresh();
    }
  };
  setData = ({name, id, tracks, trackCount = tracks.length}: PlaylistData) => {
    this.setState(
      {
        playlist: tracks,
        oriList: tracks,
        name,
        loading: false,
        playlistId: id,
        sortMode: 'time',
        trackCount,
      },
      () => {
        this._list?.endRefresh();
        this.attachLocalPath(tracks);
        this.loadLastPlayedSong(this.state.api, tracks);
      },
    );
  };
  netEaseStorageList = (e?: TrackId) => {
    if (e) {
      users
        .getNeteasePlaylistCache()
        .then((t) => {
          if (!this.active || this.networkLoaded) return;
          const a = t.find((t) => t.id === e);
          if (!a) return;
          const {tracks, name} = a;
          if (tracks.length > 0) {
            this.setData({
              id: e,
              name,
              tracks,
              trackCount: this.state.trackCount ?? tracks.length,
            });
          }
        })
        .catch((error) => {
          if (!(error instanceof Error && error.name === 'NotFoundError'))
            toast('读取歌单缓存失败：' + errorMessage(error));
        });
    }
  };
  attachLocalPath = async (tracks: TrackFields[]) => {
    this.localMatchRequest?.abort();
    const matching = getContext().get('crossSource');
    if (!matching || !tracks.length) return;
    const request = (this.localMatchRequest = new AbortController());
    try {
      const paths = await matching.localMatches(tracks, {signal: request.signal});
      if (!this.active || request.signal.aborted || this.state.oriList !== tracks) return;
      const withLocal = tracks.map((track, index) =>
        paths[index] ? {...track, localPath: paths[index]} : track,
      );
      this.setState({playlist: withLocal, oriList: withLocal});
    } catch (error) {
      if (this.active && !request.signal.aborted && getContext().get('crossSource') === matching)
        toast('匹配本地歌曲失败：' + errorMessage(error));
    }
  };
  searchSong = (e: string, a = true, n = true) => {
    let t;
    const state = this.state;
    const {playlist, oriList, searchText} = state;
    if (playlist) {
      t =
        e.match(':0') || e.length < 1
          ? utils.filterHelper.search([...oriList], e)
          : utils.filterHelper.search(playlist, e);
      this.setState({
        playlist: t,
        searching: e !== '',
        showRestore: a && e !== '',
        searchText: n ? e : searchText,
        orderText: e === '' ? '' : this.state.orderText,
      });
      this.syncPlayingIndex(playlist, t);
    } else {
      this.setState({
        searchText: null,
      });
    }
  };
  syncPlayingIndex = (e: TrackFields[], t: TrackFields[]) => {
    const playingIndex = this.state.playingIndex;
    if (playingIndex !== -1) {
      const n = e[playingIndex];
      const playingIndex_1 = t.findIndex((e) => e.id === n.id);
      this.setState({
        playingIndex: playingIndex_1,
      });
    }
  };
  onRestore = () => {
    const oriList = this.state.oriList;
    this.setState({
      playlist: oriList,
      showRestore: false,
      searchText: '',
      orderText: '',
      playingIndex: -1,
    });
  };
  onRefresh = () => {
    const params = this.props.route.params;
    if (params) {
      this.switchPlaylist(params);
    }
  };
  onSort = () => {
    let orderText;
    const sortMode = this.state.sortMode;
    const sortMode_1 = sortModes.sortModeMap[sortMode];
    switch (sortMode_1) {
      case 'time':
        orderText = '';
        this.searchSong(`${this.state.searchText}:0`, false, false);
        break;
      case 'song':
        orderText = sortModes.orderTexts.song;
        this.searchSong(utils.filterHelper.searchTypesMap.bySong, false, false);
        break;
      case 'singer':
        orderText = sortModes.orderTexts.singer;
        this.searchSong(utils.filterHelper.searchTypesMap.byArtist, false, false);
        break;
      case 'album':
        orderText = sortModes.orderTexts.album;
        this.searchSong(utils.filterHelper.searchTypesMap.byAlbum, false, false);
        break;
      case 'random':
        orderText = sortModes.orderTexts.random;
        this.searchSong(utils.filterHelper.searchTypesMap.byRandom, false, false);
    }
    this.setState({
      orderText,
      sortMode: sortMode_1,
    });
  };
  onSortText = () => {
    const state = this.state;
    const {orderText, playlist} = state;
    switch (orderText) {
      case sortModes.orderTexts.song:
      case sortModes.orderTexts.singer:
      case sortModes.orderTexts.album:
        this.setState({
          playlist: [...playlist].reverse(),
        });
        break;
      case sortModes.orderTexts.random:
        this.searchSong(':4', false, false);
    }
  };
  onUser = () => {
    const state = this.state;
    const {api, creator} = state;
    if (api === providers.netEase) {
      const userId = creator?.userId;
      if (userId) {
        this.props.navigation.navigate('UserPage', {
          sourceId: 'org.openrewind.netease',
          id: String(userId),
        });
      }
    }
  };
  _renderIndexPath = ({row}: {row: number}) => {
    return this._renderItem({
      item: this.state.playlist[row],
      index: row,
    });
  };
  onSubscribe = async (e: TrackId) => {
    if (this.subscribeBusy) return;
    this.subscribeBusy = true;
    this.setState({subscribePending: true});
    const state = this.state;
    const {api, subscribed} = state;
    const s = subscribed ? 'unsubscribe' : 'subscribe';
    try {
      await actions.onSubscribe(e, s, api);
      if (this.active)
        this.setState({
          subscribed: !subscribed,
        });
      events.emitter.emit('SourcePlaylistChanged', {
        sourceId: sourceIds[api as keyof typeof sourceIds],
        playlistId: String(e),
      });
    } catch (error) {
      if (!this.active || !isOnlineProvider(api)) return;
      try {
        if (await offerPlatformPage(api, 'playlist', String(e), error, this.lifetime.signal)) {
          events.emitter.emit('SourcePlaylistChanged', {
            sourceId: sourceIds[api],
            playlistId: String(e),
          });
        }
      } catch (cause) {
        if (this.active) toast(errorMessage(cause));
      }
    } finally {
      this.subscribeBusy = false;
      if (this.active) this.setState({subscribePending: false});
    }
  };
  onHeartMode = async () => {
    if (this.heartBusy || !this.state.playlist.length) return;
    this.heartBusy = true;
    this.setState({heartPending: true});
    const playlistId = this.state.playlistId;
    try {
      await actions.onHeartMode(this, () => this.active && this.state.playlistId === playlistId);
    } finally {
      this.heartBusy = false;
      if (this.active) this.setState({heartPending: false});
    }
  };
  onLastPlay = () => {
    const state = this.state;
    const {lastPlayedSong, playlist} = state;
    if (!(playlist?.length <= 0)) {
      if (lastPlayedSong) {
        const s = playlist.findIndex((e) => e.id === lastPlayedSong.id);
        if (s >= 0) {
          actions.playMusic(lastPlayedSong, s, this);
          this._list?.scrollTo({
            x: 0,
            y: this.headerHeight + s * constants.ITEM_HEIGHT,
          });
        }
        this.setState({
          lastPlayedSong: null,
        });
      } else {
        actions.playMusic(playlist[0], 0, this);
      }
    }
  };
  _renderItem = ({item, index}: {item: TrackFields; index: number}) => {
    const state = this.state;
    const {api, playingIndex, isTopList} = state;
    const d = actions.formatItemData(item, api);
    return (
      <SwipeTrackRow
        api={api}
        lastRank={item.lastRank}
        showRank={isTopList}
        songItem={item}
        index={index}
        song={d.song}
        album={d.album}
        singer={d.artist}
        alias={d.alias}
        onPress={() => {
          return actions.playMusic(item, index, this);
        }}
        detail={() => {
          const remove = getApi(item, api) === api ? this.playlistRemoval() : undefined;
          showTrackDetails({
            song: item,
            index,
            api,
            removeFromPlaylist: remove ? () => remove([item]) : undefined,
          });
        }}
        addToQueue={function () {
          return actions.addToQueue(item, api);
        }}
        isExist={!!item.localPath}
        onMV={function () {
          return actions.onMV(item, api);
        }}
        showMV={d.showMV}
        playing={index === playingIndex}
      />
    );
  };
  playlistRemoval() {
    const {isCreatedByMe, api, playlistId} = this.state;
    if (!isCreatedByMe || playlistId == null) return;
    const sourceId = sourceIds[api as keyof typeof sourceIds] ?? api;
    const source = getContext().sources.get(sourceId);
    const remove = source?.playlists?.remove;
    if (!remove) return;
    return async (songs: TrackFields[]) => {
      if (
        !this.active ||
        this.state.api !== api ||
        this.state.playlistId !== playlistId ||
        !this.state.isCreatedByMe
      )
        throw new Error('歌单已变更');
      const refs = songs.map((song) => toTrack(song, api).ref);
      await remove(String(playlistId), refs, {signal: this.lifetime.signal});
      events.emitter.emit('SourcePlaylistChanged', {sourceId, playlistId: String(playlistId)});
    };
  }
  onTop = () => {
    this._list?.scrollTo({
      x: 0,
      y: 0,
    });
  };
  goBack = () => {
    this.props.navigation.goBack();
  };
  onInsertLastPlayed = () => {
    const state = this.state;
    const {lastPlayedSong, api} = state;
    if (lastPlayedSong) {
      actions.addToQueue(lastPlayedSong, api);
    }
  };
  getPlaylistUrl = () => {
    let e;
    const state = this.state;
    const {api, playlistId} = state;
    switch (api) {
      case providers.netEase:
        e = `https://music.163.com/#/playlist?id=${playlistId}`;
        break;
      case providers.qqMusic:
        e = `https://y.qq.com/n/yqq/playlist/${playlistId}.html`;
        break;
      default:
        throw new Error('不支持的歌单来源');
    }
    return e;
  };
  onWebview = () => {
    const url = this.getPlaylistUrl();
    this.props.navigation.navigate('WebViewPage', {
      url,
    });
  };
  onCopy = () => {
    const e = this.getPlaylistUrl();
    Clipboard.setString(e);
    toast(`${locales.COPIED} ${e}`);
  };
  onOpenUrl = () => {
    const e = this.getPlaylistUrl();
    ReactNative.Linking.openURL(e);
  };
  onShare = () => {
    const message = this.getPlaylistUrl();
    ReactNative.Share.share({
      message,
    });
  };
  componentDidMount() {
    this.active = true;
    const params = this.props.route.params;
    this.switchPlaylist(params);
    this.playlistSub = events.emitter.addListener(
      'SourcePlaylistChanged',
      ({sourceId, playlistId}) => {
        if (
          sourceId === sourceIds[params.api as keyof typeof sourceIds] &&
          playlistId === String(params.playlist.id ?? params.playlist.dissid)
        )
          this.onRefresh();
      },
    );
    this.playerSub = subscribePlaybackEvent('Player', (t) => {
      if (t.type !== 'clearPlayingList') {
        const {song, api} = t;
        const n = this.state.playlist;
        if (song && api === providers.netEase) {
          const playingIndex = n.findIndex((e) => e.id === song.id);
          if (playingIndex >= 0) {
            this.setState({
              playingIndex,
            });
          }
        }
      } else {
        this.setState({
          playingIndex: -1,
        });
      }
    });
  }
  componentWillUnmount() {
    this.localMatchRequest?.abort();
    this.active = false;
    this.lifetime.abort();
    this.playlistSub?.remove();
    this.playerSub.remove();
  }
  render() {
    const state = this.state;
    const {api, coverImgUrl, name, trackCount, id, creator} = state;
    const artwork = api === 'netEase' ? neteaseArtwork(coverImgUrl, 500) : coverImgUrl;
    return (
      <CollectionSurface artwork={artwork}>
        {(colors) => (
          <components.PageContainer
            headerStyle={{backgroundColor: colors.top, borderBottomWidth: 0}}
            title={locales.MIX}
            goBack={this.goBack}
            onTop={this.onTop}
            textInput={!state.loading}
            onChangeText={this.searchSong}
            searchText={state.searchText ?? undefined}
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
              onRefresh={this.onRefresh}
              refreshHeader={PlaylistTabs}
              renderEmpty={() =>
                this.state.loading ? (
                  <TrackListPlaceholder />
                ) : this.state.loadError ? (
                  <ReactNative.View />
                ) : (
                  <Text style={{padding: 24, textAlign: 'center', opacity: 0.65}}>暂无歌曲</Text>
                )
              }
              renderHeader={() => {
                return (
                  <ReactNative.View
                    onLayout={({nativeEvent}) => {
                      this.headerHeight = nativeEvent.layout.height;
                    }}
                  >
                    <PlaylistForeground
                      colors={colors}
                      coverImgUrl={artwork}
                      name={name}
                      api={api}
                      trackCount={trackCount}
                      onRestore={this.onRestore}
                      showRestore={this.state.showRestore}
                      subscribed={this.state.subscribed}
                      onSubscribe={() => {
                        return this.onSubscribe(id!);
                      }}
                      savePic={() => {
                        return actions.savePic(coverImgUrl, this.state.name);
                      }}
                      onSort={this.onSort}
                      orderText={this.state.orderText}
                      onSortText={() => {
                        return this.onSortText();
                      }}
                      onHeartMode={api === 'netEase' ? this.onHeartMode : undefined}
                      heartDisabled={!this.state.playlist.length}
                      heartPending={this.state.heartPending}
                      subscribePending={this.state.subscribePending}
                      heartMode={this.state.heartMode}
                      onMult={() => {
                        return this.setState({
                          showMult: true,
                        });
                      }}
                      lastPlayedSong={this.state.lastPlayedSong}
                      onPlay={state.playlist.length > 0 ? this.onLastPlay : undefined}
                      onInsert={this.onInsertLastPlayed}
                      isCreatedByMe={this.state.isCreatedByMe}
                      onWebview={this.onWebview}
                      creator={creator}
                      onUser={this.onUser}
                      onCopy={this.onCopy}
                      onOpenUrl={this.onOpenUrl}
                      onShare={this.onShare}
                    />
                    {this.state.loadError && (
                      <ReactNative.View
                        style={{paddingHorizontal: 24, paddingVertical: 12, gap: 8}}
                      >
                        <Text>{this.state.loadError}</Text>
                        <components.TextButton
                          text="重试"
                          onPress={this.onRefresh}
                          style={{minHeight: 48}}
                        />
                      </ReactNative.View>
                    )}
                  </ReactNative.View>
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
              api={this.state.api}
              onRemove={this.playlistRemoval()}
            />
          </components.PageContainer>
        )}
      </CollectionSurface>
    );
  }
}
export default Playlist;

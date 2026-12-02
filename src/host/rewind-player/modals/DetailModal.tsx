import {
  collectTracks,
  closeNowPlaying,
  savePicture,
  subscribeModal,
} from '../../shared/rewind-ui/modals/commands';
import {closePlayer, insertTracks} from '../../shared/rewind-ui/player/commands';
import {toast} from '../../shared/rewind-ui/native/toast';
import * as React from 'react';
import * as ReactNative from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import * as Index from '../../shared/rewind-ui/components/index';
import Text from '../../shared/rewind-ui/components/Text';
import LibraryTrackActions from '../../rewind-library/LibraryTrackActions';
import {ReducedMotionContext} from '../../shared/rewind-ui/theme/motion';
import providers from '../../shared/catalog-ui/services/providers';
import * as constants from '../../shared/rewind-ui/theme/constants';
import TrackActions from './trackActions';
import names from '../../shared/rewind-ui/events/names';
import icons from '../../shared/rewind-ui/theme/icons';
import locales from '../../shared/rewind-ui/locales/index';
import downloadModule from '../../shared/catalog-ui/services/download';
import * as events from '../../shared/rewind-ui/events/index';
import * as utils from '../../shared/rewind-ui/utils/index';
import * as trackInfo from '../../shared/catalog-ui/services/trackInfo';
import queue from '../../shared/rewind-ui/player/videoActions';
import ActionRow from '../../shared/rewind-ui/modals/ActionRow';
import _mediaStore from '../../shared/rewind-ui/native/mediaStore';
import type {Provider} from '../../shared/catalog-ui/services/providers';
import type {TrackFields, TrackId, Artist} from '../../shared/catalog-ui/services/track';
import type {TrackDetails} from '../../shared/rewind-ui/modals/types';
import type {Subscription} from '../../shared/rewind-ui/events/Emitter';
import type {NavigateArgs} from '../../shared/rewind-ui/navigation/types';
import {errorMessage} from '../../shared/rewind-ui/utils/types';
import {getApi} from '../../shared/catalog-ui/services/trackFields';
import type {Context} from '@openrewind/core';
import {
  onlineProvider,
  requireOnlineTrack,
  trackActions,
  trackSourceId,
  type TrackAction,
} from './trackCapabilities';
interface Tool {
  action: TrackAction;
  title: string;
  value?: string;
  needCheck?: boolean;
}
interface State {
  song: ReturnType<typeof trackInfo.extractFullInfo> | null;
  songItem: TrackFields | null;
  api: Provider | null;
  tools: Tool[];
  artists: Artist[];
  playlistId?: TrackId | null;
  mainModalShow: boolean;
  sonModalShow: boolean;
  mvid: TrackId | null;
  player?: TrackDetails['player'];
  entitySourceId?: string;
  sourceAlbum?: {id: string; name: string};
}
const D = {
  title: locales.DELETE_FROM_PLAYLIST,
  icon: {
    name: icons.DELETE,
    color: constants.COLORS.secondary,
  },
};
class DetailModal extends React.PureComponent<{ctx: Context; showLibraryActions?: boolean}, State> {
  static contextType = ReducedMotionContext;
  context = false;
  private inserting = false;
  sub?: Subscription;
  state: State = {
    song: null,
    songItem: null,
    api: null,
    tools: [],
    artists: [],
    mainModalShow: false,
    sonModalShow: false,
    mvid: null,
  };
  getData = (e: TrackDetails) => {
    const api = getApi(e.song, e.api);
    const songItem = {...e.song, api};
    const online = onlineProvider(songItem);
    const source = this.props.ctx.sources.get(trackSourceId(songItem));
    const entitySourceId =
      source?.entityTracks && this.props.ctx.ui.pages().some((page) => page.id === 'source-entity')
        ? source.id
        : undefined;
    const artists = entitySourceId
      ? (songItem.artists ?? []).filter(
          ({id, name}) => id != null && id !== '' && !!name && name !== '<unknown>',
        )
      : online
        ? (trackInfo.extractSingerItem(songItem, api) ?? [])
        : [];
    const albumId =
      songItem.albumId ?? (typeof songItem.album === 'object' ? songItem.album.id : undefined);
    const song = trackInfo.extractFullInfo(songItem, 'big');
    const sourceAlbum =
      entitySourceId &&
      albumId != null &&
      albumId !== '' &&
      song.album &&
      song.album !== '<unknown>'
        ? {id: String(albumId), name: song.album}
        : undefined;
    const values: Partial<Record<TrackAction, string>> = {
      artist: artists.map((item) => item.name).join('/'),
      album: entitySourceId ? sourceAlbum?.name : trackInfo.extractAlbumName(songItem, api),
    };
    const tools: Tool[] = trackActions(songItem, api, this.props.ctx).map((action) => ({
      ...TrackActions[action],
      action,
      value: values[action],
    }));
    const mvid = online
      ? (typeof e.song.mv === 'object' ? e.song.mv.vid : e.song.mv) ||
        e.song.vid ||
        e.song.mvid ||
        null
      : null;
    this.setState({
      song,
      songItem,
      api,
      tools,
      artists,
      entitySourceId,
      sourceAlbum,
      playlistId: online ? e.playlistId : null,
      mvid,
      player: e.player,
    });
  };
  onClose = () => {
    this.setState({
      song: null,
      songItem: null,
      tools: [],
      artists: [],
      api: null,
      playlistId: null,
      mvid: null,
      player: undefined,
      entitySourceId: undefined,
      sourceAlbum: undefined,
      mainModalShow: false,
      sonModalShow: false,
    });
  };
  renderTools = (e: Tool[]) => {
    return e.map((e) => {
      if (e.needCheck && !e.value) {
        return null;
      }
      return (
        <ActionRow
          key={e.action}
          title={e.title}
          value={e.value}
          onPress={() => {
            return this.onListItem(e.action);
          }}
        />
      );
    });
  };
  deleteFromLocalAlert = () => {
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
        onPress: this.deleteFromLocal,
      },
    ]);
  };
  deleteFromLocal = async () => {
    const state = this.state;
    const {songItem} = state;
    try {
      const id = songItem?.sourceRef?.trackId ?? songItem?.id;
      if (id == null || !songItem) throw new Error('歌曲缺少本地标识');
      if (getApi(songItem, state.api ?? undefined) !== 'local')
        throw new Error('歌曲不属于本地媒体库');
      if (songItem.sourceRef && songItem.sourceRef.sourceId !== 'org.openrewind.local')
        throw new Error('歌曲不属于本地媒体库');
      const removed = await _mediaStore.deleteAudio(id);
      if (removed) {
        events.emitter.emit(names.DeleteFromLocal, {
          trackId: String(id),
        });
        this.onClose();
      }
    } catch (error) {
      toast(`${locales.DELETE_FAILED}：${errorMessage(error)}`);
    }
  };
  alertDeleteFromPlaylist = () => {
    ReactNative.Alert.alert(locales.WARN, locales.CONFIRM_DELETE_FROM_PLAYLIST, [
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
          return this.deleteFromPlaylist();
        },
      },
    ]);
  };
  deleteFromPlaylist = () => {
    let trackid;
    const state = this.state;
    const {songItem} = state;
    if (!songItem) return;
    const api = this.onlineApi();
    if (!api) return;
    switch (api) {
      case providers.netEase:
        trackid = songItem.id;
        if (trackid == null) return;
        events.emitter.emit(names.DeleteFromPlaylist, {
          api,
          trackid,
        });
        break;
      case providers.qqMusic:
        trackid = songItem.songid || songItem.id;
        if (trackid == null) return;
        events.emitter.emit(names.DeleteFromPlaylist, {
          api,
          trackid,
        });
    }
  };
  onListItem = (e: TrackAction) => {
    const n: Record<TrackAction, () => void> = {
      queue: this.insertToQueue,
      collect: this.onCollect,
      artist: this.onArtist,
      album: this.onAlbum,
      comment: this.onComment,
      share: this.onShare,
      lyric: this.onLyric,
      download: this.onDownload,
      deleteLocal: this.deleteFromLocalAlert,
    };
    n[e]?.();
  };
  onlineApi = () => {
    try {
      if (!this.state.songItem) return undefined;
      return requireOnlineTrack(this.state.songItem, this.state.api ?? undefined);
    } catch (error) {
      toast(errorMessage(error));
      return undefined;
    }
  };
  onCollect = () => {
    const state = this.state;
    const {api, songItem} = state;
    if (!api || !songItem) return;
    this.onClose();
    collectTracks({
      api,
      song: songItem,
    });
  };
  onMV = () => {
    const state = this.state;
    const {mvid} = state;
    const api = this.onlineApi();
    if (mvid && api) {
      queue.playMV(mvid, api);
      this.onClose();
    }
  };
  onLyric = () => {
    const state = this.state;
    const {songItem} = state;
    const api = this.onlineApi();
    if (!api || !songItem) return;
    const uid = trackInfo.extractFullInfo(songItem).uid;
    if (uid == null) return;
    this.navigateTo('LyricPage', {
      id: uid,
      item: songItem,
      api,
    });
  };
  onShare = () => {
    let message;
    const state = this.state;
    const {songItem} = state;
    const api = this.onlineApi();
    if (!api) return;
    if (!songItem) return;
    const o = trackInfo.extractFullInfo(songItem);
    const r = utils.parseArtist(o.singer);
    const o_uid = o.uid;
    switch (api) {
      case providers.netEase:
        message = `${r} - ${o.song} : http://music.163.com/song?id=${o_uid} (@网易云音乐)`;
        break;
      case providers.qqMusic:
        message = `${r} - ${o.song} : https://y.qq.com/n/yqq/song/${o_uid}.html (@QQ音乐)`;
    }
    if (!message) return;
    ReactNative.Share.share({
      message,
    });
  };
  navigateTo = (...args: NavigateArgs) => {
    utils.universalNavigator.navigate(...args);
    closePlayer();
    closeNowPlaying();
    this.onClose();
  };
  onArtist = () => {
    if (!this.state.entitySourceId && !this.onlineApi()) return;
    const artists = this.state.artists;
    if (artists.length > 1) {
      this.setState({
        sonModalShow: true,
      });
    } else if (artists.length > 0) {
      this.onSingleArtist(artists[0]);
    }
  };
  onSingleArtist = (item: Artist) => {
    if (this.state.entitySourceId && item.id != null && item.name) {
      this.openSourceEntity('artist', String(item.id), item.name);
      return;
    }
    const api = this.onlineApi();
    if (item?.name && api) {
      this.navigateTo('ArtistPage', {
        item: {...item, name: item.name},
        api,
      });
    }
  };
  onAlbum = () => {
    const state = this.state;
    const {songItem} = state;
    if (state.entitySourceId) {
      if (state.sourceAlbum)
        this.openSourceEntity('album', state.sourceAlbum.id, state.sourceAlbum.name);
      return;
    }
    const api = this.onlineApi();
    if (!songItem || !api) return;
    const item = trackInfo.extractAlbumItem(songItem, api);
    if (!item || typeof item !== 'object' || Array.isArray(item)) return;
    this.navigateTo('AlbumPage', {
      item: {...item, name: 'name' in item ? (item.name ?? undefined) : undefined},
      api,
    });
  };
  openSourceEntity = (kind: 'artist' | 'album', id: string, title: string) => {
    const {entitySourceId: sourceId} = this.state;
    const {ctx} = this.props;
    if (!sourceId || !ctx.sources.get(sourceId)?.entityTracks) return toast('音源不可用');
    ctx.ui.navigate('source-entity', {sourceId, kind, id, title});
    closePlayer();
    closeNowPlaying();
    this.onClose();
  };
  onComment = () => {
    const state = this.state;
    const {songItem, api} = state;
    if (!songItem || !api) return;
    if (!this.props.ctx.sources.get(trackSourceId(songItem, api))?.comments) {
      if (state.tools.some(({action}) => action === 'comment')) toast('当前音源未提供评论');
      return;
    }
    if (state.player) {
      this.onClose();
      state.player.openComments();
      return;
    }
    this.navigateTo('CommentPage', {
      api,
      song: songItem,
    });
    this.onClose();
  };
  insertToQueue = async () => {
    const {songItem, api} = this.state;
    if (!songItem || !api || this.inserting) return;
    this.inserting = true;
    try {
      await insertTracks({
        tracks: [songItem],
        api,
        onInserted: () => {
          if (this.state.songItem === songItem) this.onClose();
        },
      });
    } finally {
      this.inserting = false;
    }
  };
  onDownload = () => {
    const state = this.state;
    const {songItem} = state;
    const api = this.onlineApi();
    if (!songItem || !api) return;
    const o = trackInfo.extractFullInfo(songItem);
    const i = this.songName(o.song, o.singer);
    const o_uid = o.uid;
    if (o_uid == null) return;
    downloadModule.download(i, o_uid, api, {
      song: o.song,
      singer: o.singer,
      album: o.album,
      img: o.img,
    });
  };
  saveCover = () => {
    const state = this.state;
    const {song, songItem} = state;
    if (!song || !songItem) return;
    savePicture({
      img: song.img,
      song: songItem.name,
    });
  };
  songName = function (e: string | undefined, t: TrackFields['singer']) {
    return `${utils.parseArtist(t)} - ${e}`.replace(/\//gi, 'x');
  };
  componentDidMount() {
    this.sub = subscribeModal('DetailModal', (t) => {
      this.setState({
        mainModalShow: true,
      });
      this.getData(t);
    });
  }
  componentWillUnmount() {
    this.sub?.remove();
  }
  render() {
    const state = this.state;
    const {song, playlistId, mvid, mainModalShow, sonModalShow, tools, artists} = state;
    return (
      <ReactNative.Modal
        animationType={this.context ? 'none' : 'slide'}
        transparent
        onRequestClose={this.onClose}
        visible={mainModalShow}
      >
        <ReactNative.View style={w.container}>
          <ReactNative.Pressable
            accessibilityRole="button"
            accessibilityLabel="关闭歌曲菜单"
            style={ReactNative.StyleSheet.absoluteFill}
            onPress={this.onClose}
          />
          <SafeAreaView edges={['bottom']} style={w.sheet}>
            <ReactNative.ScrollView
              style={{
                width: '100%',
                flexGrow: 0,
                flexShrink: 1,
              }}
              showsVerticalScrollIndicator={false}
              overScrollMode={'never'}
            >
              {song ? (
                <ReactNative.View style={w.songAvatar}>
                  <ReactNative.TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel="保存封面"
                    onPress={this.saveCover}
                  >
                    <ReactNative.Image
                      source={{
                        uri: song.img,
                      }}
                      style={{
                        height: 52,
                        width: 52,
                        borderRadius: 6,
                      }}
                    />
                  </ReactNative.TouchableOpacity>
                  <ReactNative.View style={{flex: 1, gap: 4}}>
                    <Index.Selectable
                      numberOfLines={3}
                      style={[
                        w.text,
                        {
                          fontSize: 18,
                          fontWeight: 'bold',
                        },
                      ]}
                    >
                      {song.song}
                    </Index.Selectable>
                    <Index.Selectable
                      style={[
                        w.text,
                        {
                          fontSize: 13,
                        },
                      ]}
                    >
                      {song.album}
                    </Index.Selectable>
                  </ReactNative.View>
                  {mvid ? (
                    <Index.TouchableBorderless accessibilityLabel="播放 MV" onPress={this.onMV}>
                      <Text>MV</Text>
                    </Index.TouchableBorderless>
                  ) : null}
                </ReactNative.View>
              ) : null}
              <ReactNative.View style={w.tool}>
                {state.songItem && state.api && this.props.showLibraryActions && (
                  <LibraryTrackActions
                    ctx={this.props.ctx}
                    song={state.songItem}
                    api={state.api}
                    onClose={this.onClose}
                  />
                )}
                {this.renderTools(tools)}
                {state.player && (
                  <ActionRow
                    title={locales.SLEEP_TIMER}
                    onPress={() => {
                      this.onClose();
                      state.player?.openTimer();
                    }}
                  />
                )}
                {state.player?.recordPlay && (
                  <ActionRow
                    title="记录播放次数"
                    onPress={() => {
                      this.onClose();
                      state.player?.recordPlay?.();
                    }}
                  />
                )}
                {playlistId && (
                  <ReactNative.View
                    style={{
                      width: '100%',
                      marginTop: 8,
                      borderTopWidth: ReactNative.StyleSheet.hairlineWidth,
                      borderTopColor: constants.palette.border,
                    }}
                  >
                    <ActionRow destructive title={D.title} onPress={this.alertDeleteFromPlaylist} />
                  </ReactNative.View>
                )}
              </ReactNative.View>
            </ReactNative.ScrollView>
            <ReactNative.TouchableOpacity
              accessibilityRole="button"
              onPress={this.onClose}
              style={{height: 48, flexShrink: 0, alignItems: 'center', justifyContent: 'center'}}
            >
              <Text style={{fontSize: 16, opacity: 0.7}}>{locales.CANCEL}</Text>
            </ReactNative.TouchableOpacity>
          </SafeAreaView>
          <ReactNative.Modal
            animationType={this.context ? 'none' : 'fade'}
            transparent={true}
            onRequestClose={() => {
              return this.setState({
                sonModalShow: false,
              });
            }}
            visible={sonModalShow}
          >
            <ReactNative.View style={w.container}>
              <ReactNative.Pressable
                accessibilityRole="button"
                accessibilityLabel="关闭艺人列表"
                style={ReactNative.StyleSheet.absoluteFill}
                onPress={() => this.setState({sonModalShow: false})}
              />
              <SafeAreaView edges={['bottom']} style={w.sheet}>
                <ReactNative.ScrollView>
                  {artists?.map((t, a) => {
                    return (
                      <ActionRow
                        key={a}
                        value={t.name}
                        title={String(a + 1)}
                        onPress={() => {
                          return this.onSingleArtist(t);
                        }}
                      />
                    );
                  })}
                </ReactNative.ScrollView>
              </SafeAreaView>
            </ReactNative.View>
          </ReactNative.Modal>
        </ReactNative.View>
      </ReactNative.Modal>
    );
  }
}
export default DetailModal;
const w = ReactNative.StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  sheet: {
    maxHeight: '85%',
    paddingTop: 16,
    backgroundColor: constants.palette.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
  },
  text: {
    fontSize: 16,
    textAlign: 'left',
  },
  songAvatar: {
    flexDirection: 'row',
    gap: 14,
    alignItems: 'center',
    paddingHorizontal: 24,
    marginBottom: 10,
  },
  tool: {
    width: '100%',
    alignSelf: 'center',
    alignItems: 'center',
  },
});

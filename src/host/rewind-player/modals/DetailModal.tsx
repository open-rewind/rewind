import {DisplayThemeContext} from '@openrewind/core';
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
import {FloatingSheet} from '@openrewind/core/ui';
import * as Index from '../../shared/rewind-ui/components/index';
import Text from '../../shared/rewind-ui/components/Text';
import LibraryTrackActions from '../../rewind-library/LibraryTrackActions';
import providers from '../../shared/catalog-ui/services/providers';
import * as constants from '../../shared/rewind-ui/theme/constants';
import TrackActions from './trackActions';
import names from '../../shared/rewind-ui/events/names';
import icons from '../../shared/rewind-ui/theme/icons';
import locales from '../../shared/rewind-ui/locales/index';
import * as events from '../../shared/rewind-ui/events/index';
import * as utils from '../../shared/rewind-ui/utils/index';
import * as trackInfo from '../../shared/catalog-ui/services/trackInfo';
import queue from '../../shared/rewind-ui/player/videoActions';
import ActionRow from '../../shared/rewind-ui/modals/ActionRow';
import _mediaStore from '../../shared/rewind-ui/native/mediaStore';
import type {Provider} from '../../shared/catalog-ui/services/providers';
import type {TrackFields, TrackId} from '../../shared/catalog-ui/services/track';
import type {TrackDetails} from '../../shared/rewind-ui/modals/types';
import type {Subscription} from '../../shared/rewind-ui/events/Emitter';
import type {NavigateArgs} from '../../shared/rewind-ui/navigation/types';
import {errorMessage} from '../../shared/rewind-ui/utils/types';
import {getApi} from '../../shared/catalog-ui/services/trackFields';
import {albumRoute} from '../../shared/catalog-ui/services/entityRoutes';
import {toTrack} from '../../shared/catalog-ui/services/cordisTracks';
import type {Context} from '@openrewind/core';
import {FavoriteLocations} from '../../rewind-library/FavoriteControl';
import SourceSwitchSheet from './SourceSwitchSheet';
import {useDisplayColors} from '../../shared/rewind-ui/theme/useDisplayColors';
import type Player from '../player';
import {shareableLine} from '../player/lyricSelection';
import ShareLyricsSheet, {type LyricShare} from './ShareLyricsSheet';
import {
  onlineProvider,
  openTrackArtist,
  requireOnlineTrack,
  trackActions,
  trackArtists,
  trackArtistSource,
  trackSourceId,
  type TrackAction,
} from './trackCapabilities';
interface Tool {
  action: TrackAction;
  title: string;
  icon: string;
  value?: string;
  needCheck?: boolean;
}
interface State {
  share?: LyricShare;
  song: ReturnType<typeof trackInfo.extractFullInfo> | null;
  songItem: TrackFields | null;
  api: Provider | null;
  tools: Tool[];
  artists: ReturnType<typeof trackArtists>;
  removeFromPlaylist?: TrackDetails['removeFromPlaylist'];
  replaceInPlaylist?: TrackDetails['replaceInPlaylist'];
  overlay?: 'favorite' | 'source';
  mainModalShow: boolean;
  artistMode?: 'direct' | 'menu';
  mvid: TrackId | null;
  player?: TrackDetails['player'];
  entitySourceId?: string;
  sourceAlbum?: {id: string; name: string};
  onlineAlbum?: ReturnType<typeof trackInfo.extractAlbumItem>;
}
const D = {
  title: locales.DELETE_FROM_PLAYLIST,
  icon: {
    name: icons.DELETE,
    color: constants.COLORS.secondary,
  },
};
class DetailModal extends React.PureComponent<
  {
    ctx: Context;
    showLibraryActions?: boolean;
    readLyrics: Player['readLyrics'];
    matchDeviceLyrics?: boolean;
    highContrast?: boolean;
  },
  State
> {
  static contextType = DisplayThemeContext;

  private inserting = false;
  sub?: Subscription;
  state: State = {
    song: null,
    songItem: null,
    api: null,
    tools: [],
    artists: [],
    mainModalShow: false,
    mvid: null,
  };
  getData = (e: TrackDetails) => {
    const api = getApi(e.song, e.api);
    const songItem = {...e.song, api};
    const online = onlineProvider(songItem, api);
    const entitySourceId = trackArtistSource(this.props.ctx, songItem, api);
    const artists = trackArtists(songItem, api, entitySourceId);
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
    const onlineAlbum = entitySourceId ? undefined : trackInfo.extractAlbumItem(songItem, api);
    const values: Partial<Record<TrackAction, string>> = {
      artist: artists.map((item) => item.name).join(' / '),
      album: sourceAlbum?.name ?? onlineAlbum?.name,
    };
    const tools: Tool[] = trackActions(songItem, api, this.props.ctx)
      .filter((action) => action !== 'album' || sourceAlbum || onlineAlbum)
      .map((action) => ({...TrackActions[action], action, value: values[action]}));
    const track = toTrack(songItem, api);
    const source = this.props.ctx.sources.get(track.ref.sourceId);
    const current = this.props.readLyrics(track.ref);
    const canShare = current?.rows
      ? current.rows.some(shareableLine)
      : source?.lyrics ||
        source?.trackActions?.includes('lyric') ||
        (api === 'local' && this.props.matchDeviceLyrics && this.props.ctx.get('crossSource'));
    if (canShare && !songItem.mainTrackId) tools.push({...TrackActions.lyric, action: 'lyric'});
    const mvid = online
      ? (typeof e.song.mv === 'object' ? e.song.mv.vid : e.song.mv) ||
        e.song.vid ||
        e.song.mvid ||
        null
      : null;
    this.setState({
      share: e.shareLyricIndex == null ? undefined : {track, ...current, index: e.shareLyricIndex},
      song,
      songItem,
      api,
      tools,
      artists,
      artistMode: e.artistPicker ? 'direct' : undefined,
      entitySourceId,
      sourceAlbum,
      onlineAlbum,
      removeFromPlaylist: api === e.api ? e.removeFromPlaylist : undefined,
      mvid,
      player: e.player,
      replaceInPlaylist: e.replaceInPlaylist,
      overlay: undefined,
    });
  };
  onClose = () => {
    this.setState({
      share: undefined,
      song: null,
      songItem: null,
      tools: [],
      artists: [],
      api: null,
      removeFromPlaylist: undefined,
      mvid: null,
      player: undefined,
      entitySourceId: undefined,
      sourceAlbum: undefined,
      onlineAlbum: undefined,
      mainModalShow: false,
      artistMode: undefined,
      overlay: undefined,
      replaceInPlaylist: undefined,
    });
  };
  back = () => {
    if (this.state.artistMode === 'menu') this.setState({artistMode: undefined});
    else this.onClose();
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
          icon={e.icon}
          destructive={e.action === 'deleteLocal'}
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
    const remove = this.state.removeFromPlaylist;
    if (!remove) return;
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
        style: 'destructive',
        onPress: async () => {
          this.onClose();
          try {
            await remove();
          } catch (error) {
            toast(`${locales.DELETE_FAILED}：${errorMessage(error)}`);
          }
        },
      },
    ]);
  };
  onListItem = (e: TrackAction) => {
    const n: Record<TrackAction, () => void> = {
      queue: this.insertToQueue,
      collect: this.onCollect,
      artist: this.onArtist,
      album: this.onAlbum,
      comment: this.onComment,
      share: this.onShare,
      lyric: () => {
        const {songItem, api} = this.state;
        if (!songItem || !api) return;
        const track = toTrack(songItem, api);
        this.setState({share: {track, ...this.props.readLyrics(track.ref)}});
      },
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
    const artists = this.state.artists;
    if (artists.length > 1) {
      this.setState({artistMode: 'menu'});
    } else if (artists.length > 0) {
      this.onSingleArtist(artists[0]);
    }
  };
  onSingleArtist = (item: State['artists'][number]) => {
    const {songItem, api, entitySourceId} = this.state;
    if (!songItem || !api) return;
    if (!openTrackArtist(this.props.ctx, item, songItem, api, entitySourceId))
      return toast('音源不可用');
    closePlayer();
    closeNowPlaying();
    this.onClose();
  };
  onAlbum = () => {
    const state = this.state;
    if (state.entitySourceId) {
      if (state.sourceAlbum) this.openSourceAlbum(state.sourceAlbum);
      return;
    }
    const api = this.onlineApi();
    const album = state.onlineAlbum && api && albumRoute(api, state.onlineAlbum);
    if (album) this.navigateTo('AlbumPage', album);
  };
  openSourceAlbum = ({id, name}: NonNullable<State['sourceAlbum']>) => {
    const {entitySourceId: sourceId} = this.state;
    const {ctx} = this.props;
    if (!sourceId) return toast('音源不可用');
    const source = ctx.sources.get(sourceId);
    if (source?.albumDetails && ctx.ui.pages().some(({id}) => id === 'AlbumPage')) {
      this.navigateTo('AlbumPage', {sourceId, id, title: name});
      return;
    }
    if (!source?.entityTracks) return toast('音源不可用');
    ctx.ui.navigate('source-entity', {sourceId, kind: 'album', id, title: name});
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
    this.navigateTo('CommentPage', {track: toTrack(songItem, api)});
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
  saveCover = () => {
    const state = this.state;
    const {song, songItem} = state;
    if (!song || !songItem) return;
    savePicture({
      img: song.img,
      song: songItem.name,
    });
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
    const themeColors = this.context as React.ContextType<typeof DisplayThemeContext>;

    const state = this.state;
    const {song, removeFromPlaylist, mvid, mainModalShow, artistMode, tools, artists} = state;
    const primary = tools.filter(({action}) => action === 'queue' || action === 'collect');
    const entities = tools.filter(
      ({action}) => action === 'album' || action === 'artist' || action === 'comment',
    );
    if (state.share)
      return (
        <ShareLyricsSheet
          request={state.share}
          matchDeviceLyrics={this.props.matchDeviceLyrics}
          close={this.onClose}
          highContrast={!!this.props.highContrast}
        />
      );
    const other = tools.filter(
      ({action}) => action === 'share' || action === 'lyric' || action === 'deleteLocal',
    );
    const source = state.songItem && this.props.ctx.sources.get(trackSourceId(state.songItem));
    const track = state.songItem && state.api ? toTrack(state.songItem, state.api) : undefined;
    const canSwitch =
      !state.player &&
      track &&
      this.props.ctx.get('crossSource') &&
      this.props.ctx.sources.list().some(({id}) => id !== track.ref.sourceId);
    const needsSwitch = track && !source;
    const byline =
      song && [utils.parseArtist(song.singer), source?.name].filter(Boolean).join(' · ');
    if (state.overlay === 'favorite' && track)
      return (
        <FavoriteLocations
          ctx={this.props.ctx}
          track={track}
          dark={!!state.player}
          onClose={this.onClose}
        />
      );
    if (state.overlay === 'source' && track)
      return (
        <SourceSwitchSheet
          ctx={this.props.ctx}
          track={track}
          dark={!!state.player}
          close={this.onClose}
          replace={state.replaceInPlaylist}
        />
      );
    return (
      <FloatingSheet open={mainModalShow} close={this.back} dark={!!state.player}>
        {artistMode ? (
          <>
            <ReactNative.View style={w.songAvatar}>
              <Text accessibilityRole="header" style={w.heading}>
                {locales.ARTIST}
              </Text>
              <Index.TouchableBorderless
                accessibilityRole="button"
                accessibilityLabel={artistMode === 'menu' ? '返回歌曲菜单' : locales.CANCEL}
                onPress={this.back}
                style={w.iconAction}
              >
                <Index.Icon
                  name={artistMode === 'menu' ? icons.ARROW_LEFT : icons.WINDOW_CLOSE}
                  size={22}
                />
              </Index.TouchableBorderless>
            </ReactNative.View>
            <ReactNative.ScrollView style={w.scroll}>
              {artists.map((artist, index) => (
                <ActionRow
                  key={index}
                  title={artist.name}
                  onPress={() => this.onSingleArtist(artist)}
                />
              ))}
            </ReactNative.ScrollView>
          </>
        ) : (
          <ReactNative.ScrollView
            style={w.scroll}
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
                    {byline}
                  </Index.Selectable>
                </ReactNative.View>
                <Index.TouchableBorderless
                  accessibilityRole="button"
                  accessibilityLabel="关闭歌曲菜单"
                  onPress={this.onClose}
                  style={w.iconAction}
                >
                  <Index.Icon name={icons.WINDOW_CLOSE} size={22} />
                </Index.TouchableBorderless>
              </ReactNative.View>
            ) : null}
            <ReactNative.View style={w.tool}>
              {needsSwitch && canSwitch && (
                <ActionRow
                  title="换源播放"
                  icon="swap-horizontal"
                  onPress={() => this.setState({overlay: 'source'})}
                />
              )}
              <ReactNative.View style={w.tiles}>
                {track && this.props.ctx.get('favoritePolicy') && (
                  <MenuTile
                    title="收藏位置"
                    icon="heart-outline"
                    run={() => this.setState({overlay: 'favorite'})}
                  />
                )}
                {primary.map((tool) => (
                  <MenuTile
                    key={tool.action}
                    title={tool.action === 'queue' ? '下一首播放' : '加入歌单'}
                    icon={tool.icon}
                    run={() => this.onListItem(tool.action)}
                  />
                ))}
              </ReactNative.View>
              {state.songItem && state.api && this.props.showLibraryActions && (
                <LibraryTrackActions
                  ctx={this.props.ctx}
                  song={state.songItem}
                  api={state.api}
                  onClose={this.onClose}
                />
              )}
              {canSwitch && !needsSwitch && (
                <ActionRow
                  title="播放来源"
                  icon="swap-horizontal"
                  onPress={() => this.setState({overlay: 'source'})}
                />
              )}
              <MenuDivider />
              {this.renderTools(entities)}
              {mvid && <ActionRow title="播放 MV" icon={icons.VIDEO_OUTLINE} onPress={this.onMV} />}
              <MenuDivider />
              {this.renderTools(other.filter(({action}) => action !== 'deleteLocal'))}
              {state.player && (
                <ActionRow
                  icon="timer-outline"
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
              {removeFromPlaylist && (
                <ReactNative.View
                  style={{
                    width: '100%',
                    marginTop: 8,
                    borderTopWidth: ReactNative.StyleSheet.hairlineWidth,
                    borderTopColor: themeColors.border,
                  }}
                >
                  <ActionRow
                    destructive
                    icon="delete-outline"
                    title={D.title}
                    onPress={this.alertDeleteFromPlaylist}
                  />
                </ReactNative.View>
              )}
              {this.renderTools(other.filter(({action}) => action === 'deleteLocal'))}
            </ReactNative.View>
          </ReactNative.ScrollView>
        )}
      </FloatingSheet>
    );
  }
}
export default DetailModal;

function MenuTile({title, icon, run}: {title: string; icon: string; run(): void}) {
  const colors = useDisplayColors();
  return (
    <ReactNative.Pressable
      accessibilityRole="button"
      onPress={run}
      style={({pressed}) => [w.tile, {backgroundColor: pressed ? colors.elevated : colors.page}]}
    >
      <Index.Icon name={icon} color={colors.accent} size={22} />
      <Text style={w.tileLabel} numberOfLines={2}>
        {title}
      </Text>
    </ReactNative.Pressable>
  );
}

function MenuDivider() {
  const colors = useDisplayColors();
  return <ReactNative.View style={[w.divider, {backgroundColor: colors.hairline}]} />;
}

const w = ReactNative.StyleSheet.create({
  text: {
    fontSize: 16,
    textAlign: 'left',
  },
  heading: {flex: 1, fontSize: 18, fontWeight: '700'},
  scroll: {width: '100%', flexGrow: 0, flexShrink: 1},
  iconAction: {width: 48, height: 48, alignItems: 'center', justifyContent: 'center'},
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
  tiles: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    gap: 8,
    marginHorizontal: 20,
    marginBottom: 8,
  },
  tile: {
    flex: 1,
    minHeight: 68,
    padding: 6,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderRadius: 12,
  },
  tileLabel: {fontSize: 13, fontWeight: '600', textAlign: 'center'},
  divider: {height: 0.5, alignSelf: 'stretch', marginHorizontal: 20, marginVertical: 4},
});

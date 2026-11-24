import {insertTracks, playTracks} from '../../rewind-ui/player/commands';
import {showTrackDetails, savePicture} from '../../rewind-ui/modals/commands';
import type {TrackFields, TrackId, Artist} from '../services/track';
import type {Provider} from '../services/providers';
import {toast} from '../../rewind-ui/native/toast';
import providers from '../services/providers';
import locales from '../../rewind-ui/locales/index';
import * as services from '../services/index';
import * as utils from '../../rewind-ui/utils/index';
import {errorMessage} from '../../rewind-ui/utils/types';
import queue from '../../rewind-ui/player/videoActions';
import users from '../storage/users';
import {getTrackKey, getSong, getSinger, getAlbum} from '../services/trackFields';
import {requireOnlineTrack, onlineProvider} from '../../../rewind-player/modals/trackCapabilities';
export interface PlaylistActionContext {
  state: {
    playlistId: TrackId | null;
    api: Provider;
    searching: boolean;
    oriList: TrackFields[];
    playlist: TrackFields[];
    showRestore: boolean;
    heartMode: boolean;
  };
  collectPlaylistOrder(): void;
}
export interface PlaylistData {
  id: TrackId;
  name?: string;
  tracks: TrackFields[];
  trackCount?: number;
  moreFunc?: () => Promise<{songs: TrackFields[]} | undefined>;
}
const p = (
  tracks: TrackFields[],
  trackIds: {
    lr?: number;
  }[],
) => {
  for (let a = 0; a < tracks.length; a++) {
    const r = trackIds[a];
    if (r && Object.prototype.hasOwnProperty.call(r, 'lr')) {
      tracks[a].lastRank = r.lr;
    }
  }
};
const m = (e: 'subscribe' | 'unsubscribe') => {
  if (e === 'subscribe') {
    toast(locales.COLLECT_SUCCESS);
  } else if (e === 'unsubscribe') {
    toast(locales.DELETE_SUCCESS);
  }
};
const b = async (id: TrackId, op: 'subscribe' | 'unsubscribe') => {
  const response = await services.Netease.subscribe_playlist({
    id,
    op,
  });
  if (response?.code !== 200) {
    throw new Error(response?.msg || locales.ERROR);
  }
  m(op);
};
const v = async (id: TrackId, op: 'subscribe' | 'unsubscribe') => {
  const response = await services.QQMusic.subscribe_playlist({
    id,
    op,
  });
  if (!response) {
    throw new Error(locales.ERROR);
  }
  m(op);
};
const g = {
  deleteFromNetease: async function ({
    playlistId,
    trackid,
  }: {
    playlistId: TrackId;
    trackid: TrackId;
  }) {
    const response = await services.Netease.playlist_tracks({
      op: 'del',
      pid: playlistId,
      tracks: trackid,
    });
    if (response?.code !== 200) {
      throw new Error(response?.message || locales.ERROR);
    }
  },
  deleteFromQQMusic: async function (id: TrackId, dirid?: TrackId) {
    if (!id || !dirid) {
      throw new Error(locales.ERROR);
    }
    const account = await services.QQMusic.getSession();
    if (!account.musicKey) {
      throw new Error('请先登录 QQ 音乐');
    }
    const response = await services.QQMusic.dislike({
      id,
      dirid,
      qq: account.musicId,
      cookies: account.cookies,
    });
    if (response?.code !== 0) {
      throw new Error(locales.ERROR);
    }
  },
  getFromNetease: async function (id: TrackId) {
    if (!id) {
      return;
    }
    const response = await services.Netease.playlist_detail(id);
    if (!response?.playlist) {
      throw new Error(response?.message || locales.ERROR);
    }
    const {tracks, name, trackIds} = response.playlist;
    if (!tracks || !trackIds || name == null) throw new Error('歌单响应缺少歌曲或名称');
    if (name.includes('榜')) {
      p(tracks, trackIds);
    }
    await users.saveNeteasePlayListCache(id, name, tracks);
    return {
      id,
      name,
      tracks,
      trackCount: response.playlist.trackCount ?? trackIds.length,
      moreFunc: response.moreFunc,
    };
  },
  getFromQQMusic: async function (id: TrackId) {
    if (!id) {
      return;
    }
    const response = await services.QQMusic.disslist({
      id,
    });
    if (!response?.[0]) {
      throw new Error(locales.ERROR);
    }
    const {songlist, dissname} = response[0];
    if (!songlist) throw new Error('歌单响应缺少歌曲列表');
    return {
      id,
      name: dissname,
      tracks: songlist,
      trackCount: songlist.length,
    };
  },
  formatItemData: function (e: TrackFields, t: Provider) {
    if (e) {
      const api = onlineProvider(e, t);
      const a: {
        song?: string;
        artist?: string | Artist[];
        album?: string;
        showMV?: boolean;
        alias?: string;
      } = {song: getSong(e), artist: getSinger(e), album: getAlbum(e)};
      if (api === providers.netEase) {
        a.showMV = !!(e.mvid || e.mv);
        a.alias = e.tns?.[0];
      } else if (api === providers.qqMusic) {
        const n = (typeof e.mv === 'object' ? e.mv?.vid : undefined) || e.vid;
        a.showMV = typeof n === 'string' && n.length > 0;
      }
      return a;
    }
    throw new Error('歌曲数据为空');
  },
  onMV: function (e: TrackFields, t: Provider) {
    try {
      const api = requireOnlineTrack(e, t);
      const id =
        api === providers.netEase
          ? (typeof e.mv === 'number' ? e.mv : undefined) || e.mvid
          : (typeof e.mv === 'object' ? e.mv.vid : undefined) || e.vid;
      if (id == null) throw new Error('歌曲未提供 MV 标识');
      queue.playMV(id, api);
    } catch (error) {
      toast(errorMessage(error));
    }
  },
  addToQueue: function (data: TrackFields, api: Provider) {
    insertTracks({tracks: [data], api});
  },
  onDetail: function (item: TrackFields, index: number, {state}: PlaylistActionContext) {
    const {playlistId, api} = state;
    showTrackDetails({song: item, index, api, playlistId});
  },
  playMusic: function (item: TrackFields, t: number, a: PlaylistActionContext) {
    const state = a.state;
    const {searching, api, oriList, playlist, showRestore, playlistId} = state;
    const d = showRestore === false ? playlist : oriList;
    let index = t;
    if (searching === true) {
      d.forEach((t, a) => {
        if (getTrackKey(t, api) === getTrackKey(item, api)) {
          index = a;
        }
      });
    }
    playTracks({song: item, tracks: d, index, api, pid: playlistId ?? undefined});
    a.collectPlaylistOrder();
  },
  savePic: function (img?: string, song?: string) {
    savePicture({
      img,
      song,
    });
  },
  onHeartMode: async function (page: PlaylistActionContext, isCurrent = () => true) {
    const {heartMode, playlist, playlistId, api} = page.state;
    if (heartMode !== true || !playlist.length) {
      return;
    }
    try {
      const song = playlist[utils.random.getInt(0, playlist.length)];
      if (onlineProvider(song, api) !== 'netEase') throw new Error('该音源不支持网易云心动模式');
      const response = await services.Netease.heart_mode({
        songId: song.id!,
        playlistId: playlistId!,
      });
      if (!isCurrent()) return;
      if (response.code === 301) {
        throw new Error(locales.NETEASE_NOT_LOGIN);
      }
      if (response.code !== 200) {
        throw new Error(response.message || response.msg || locales.ERROR);
      }
      if (!response.data?.length) {
        throw new Error('心动模式暂无可播放歌曲');
      }
      const tracks = response.data.map((item) => ({
        id: item.id,
        ...item.songInfo,
      }));
      playTracks({song: tracks[0], tracks: tracks, index: 0, api});
    } catch (error) {
      if (isCurrent()) toast(errorMessage(error));
    }
  },
  onSubscribe: function (e: TrackId, t: 'subscribe' | 'unsubscribe', a: Provider) {
    if (a === providers.netEase) {
      return b(e, t);
    }
    if (a === providers.qqMusic) {
      return v(e, t);
    }
    return Promise.reject(new Error('未知音乐来源'));
  },
};
export default g;

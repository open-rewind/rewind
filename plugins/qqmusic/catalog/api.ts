import {CatalogSchemas, QQMusicResponses} from '@openrewind/music/catalog';
const {responses, followedArtistsResponse, videoKey, videoFiles} = QQMusicResponses;
import type {
  CatalogTrackId as TrackId,
  CatalogTrackFields as TrackFields,
  QQMusicCatalog,
} from '@openrewind/music';
interface AccountRequest {
  userId: TrackId;
  cookies: string;
}
type CollectionPage = {offset?: number; limit?: number};
type CollectionRequest = AccountRequest & CollectionPage;
import {createQQHttp} from './http';
import type {RequestScope} from '../../../src/host/shared/requests';
import type {QQSessionStore} from './session';
import {createSearch} from './search';
import {createLyrics} from './lyrics';
import * as sign from './sign';
export function createQQCatalog(
  scope: RequestScope,
  sessions: QQSessionStore,
  signal?: AbortSignal,
): QQMusicCatalog & {trackDetail: ReturnType<typeof createQQHttp>['trackDetail']} {
  if (signal) scope = scope.withSignal(signal);
  sessions = sessions.withScope(scope);
  const qqHttp = createQQHttp(scope, sessions);
  const {searchSongPage} = createSearch(qqHttp.call);
  const {getLyric} = createLyrics(qqHttp.call);
  const fetch = (url: string, options?: RequestInit) =>
    scope.run(async (requestSignal) => {
      const session = await sessions.getSession();
      requestSignal.throwIfAborted();
      const headers = new Headers(options?.headers);
      const endpoint = new URL(url.replace(/^http:/, 'https:'));
      const musicEndpoint =
        endpoint.hostname.endsWith('.y.qq.com') || endpoint.hostname === 'y.qq.com';
      if (musicEndpoint) headers.set('Cookie', session.cookies);
      if (!headers.has('Referer')) headers.set('Referer', 'https://y.qq.com/');
      let body = options?.body;
      if (musicEndpoint) {
        for (const key of ['g_tk', 'g_tk_new_20200303'])
          if (endpoint.searchParams.has(key)) endpoint.searchParams.set(key, String(session.token));
        if (endpoint.searchParams.has('loginUin'))
          endpoint.searchParams.set('loginUin', session.musicId);
        if (typeof body === 'string' && body.startsWith('{')) {
          const payload = JSON.parse(body) as Record<string, unknown> & {
            comm?: Record<string, unknown>;
          };
          payload.comm = {
            ...payload.comm,
            ct: 24,
            cv: 4747474,
            format: 'json',
            platform: 'yqq.json',
            uin: session.musicId,
            g_tk: session.token,
            g_tk_new_20200303: session.token,
            ...(session.musicKey
              ? {qq: session.musicId, authst: session.musicKey, tmeLoginType: session.loginType}
              : {}),
          };
          body = JSON.stringify(payload);
          if (endpoint.searchParams.has('sign'))
            endpoint.searchParams.set('sign', sign.getSecuritySign(body));
          headers.set('Content-Type', 'application/json');
        } else if (typeof body === 'string') {
          const form = new URLSearchParams(body);
          if (form.has('g_tk')) form.set('g_tk', String(session.token));
          if (form.has('loginUin')) form.set('loginUin', session.musicId);
          body = form.toString();
          headers.set('Content-Type', 'application/x-www-form-urlencoded');
        }
      }
      const response = await globalThis.fetch(endpoint.href, {
        ...options,
        body,
        headers,
        credentials: 'include',
        signal: requestSignal as RequestInit['signal'],
      });
      if (!response.ok) throw new Error('QQ 音乐 HTTP ' + response.status);
      const text = await response.text();
      return new Response(text, {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
      });
    });
  async function searchPublic(
    kind: 'user' | 'songlist',
    keywords: string,
    page: number,
    limit: number,
  ) {
    const module = 'music.search.SearchCgiService';
    const result = await qqHttp.request(
      'https://u.y.qq.com/cgi-bin/musicu.fcg',
      {
        method: 'POST',
        headers: {'Content-Type': 'application/json', Referer: 'https://y.qq.com/'},
        body: JSON.stringify({
          [module]: {
            module,
            method: 'DoSearchForQQMusicDesktop',
            param: {
              search_type: kind === 'user' ? 8 : 3,
              query: keywords,
              page_num: page + 1,
              num_per_page: limit,
            },
          },
        }),
      },
      '搜索',
      responses.publicSearch,
    );
    const {code, data} = result[module];
    if (code !== 0 || !data) throw new Error('QQ 音乐搜索失败（' + code + '）');
    if (data.meta.ret !== 0 || (data.meta.is_filter ?? 0) < 0)
      throw new Error('QQ 音乐拒绝搜索（' + data.meta.ret + '/' + data.meta.is_filter + '）');
    const group = data.body[kind];
    if (!group) throw new Error('QQ 音乐搜索缺少结果列表');
    return {
      ...group,
      total: data.meta.nextpage === -1 ? page * limit + group.list.length : data.meta.sum,
    };
  }
  async function playlistSongsPage(key: {disstid: number; dirid?: number}, offset: number) {
    const {req_0: result} = await qqHttp.call(
      'music.srfDissInfo.DissInfo',
      'CgiGetDiss',
      {...key, song_begin: offset, song_num: 50, tag: true, userinfo: true, orderlist: true},
      '歌单歌曲',
      QQMusicResponses.playlistSongsResponse,
    );
    if (result.code !== 0 || !result.data)
      throw new Error(result.message || result.msg || 'QQ 音乐歌单读取失败（' + result.code + '）');
    const data = result.data;
    if (data.code !== 0 || data.subcode)
      throw new Error(data.msg || 'QQ 音乐歌单读取失败（' + (data.code || data.subcode) + '）');
    const end = offset + data.songlist.length;
    return {
      title: data.dirinfo?.title,
      songs: data.songlist,
      next: data.songlist.length && end < data.total_song_num ? end : undefined,
    };
  }
  class QQMusicService {
    async favoriteStatus(mid: string) {
      const {req_0: result} = await qqHttp.call(
        'music.musicasset.SongFavRead',
        'IsSongFanByMid',
        {v_songMid: [mid]},
        '喜爱状态',
        QQMusicResponses.favoriteStatusResponse,
      );
      if (result.code !== 0)
        throw new Error(result.message || result.msg || 'QQ 音乐喜爱状态业务码 ' + result.code);
      const liked = result.data?.m_fan[mid];
      if (typeof liked !== 'boolean') throw new Error('QQ 音乐未返回歌曲喜爱状态');
      return liked;
    }
    favoriteSongs(offset: number) {
      return playlistSongsPage({disstid: 0, dirid: 201}, offset);
    }
    async ownedPlaylists() {
      const session = await sessions.getSession();
      if (!session.musicKey) return [];
      const {req_0: result} = await qqHttp.call(
        'music.musicasset.PlaylistBaseRead',
        'GetPlaylistByUin',
        {uin: session.musicId},
        '读取自建歌单',
        QQMusicResponses.ownedPlaylistsResponse,
        session,
      );
      if (result.code !== 0 || !result.data)
        throw new Error(
          result.message || result.msg || 'QQ 音乐自建歌单读取失败（' + result.code + '）',
        );
      return result.data.v_playlist
        .filter(
          (item) => !item.invalid && String(item.uin) === session.musicId && Number(item.tid) > 0,
        )
        .map((item) => ({
          id: String(item.tid),
          dirId: item.dirId,
          title: item.dirName,
          artwork: item.picUrl,
          trackCount: item.songNum,
        }));
    }
    async createPlaylist(title: string) {
      const session = await sessions.getSession();
      if (!session.musicKey) throw new Error('请先登录 QQ 音乐');
      const {req_0: result} = await qqHttp.call(
        'music.musicasset.PlaylistBaseWrite',
        'AddPlaylist',
        {dirName: title, dirDesc: '', dirPicUrl: '', taglist: '', dirShow: 2},
        '创建歌单',
        QQMusicResponses.createPlaylistResponse,
        session,
      );
      if (
        result.code !== 0 ||
        (result.subcode != null && result.subcode !== 0) ||
        result.data?.retCode !== 0
      )
        throw new Error(
          result.message ||
            result.msg ||
            'QQ 音乐创建歌单失败（' +
              (result.code || result.subcode || result.data?.retCode) +
              '）',
        );
      const item = result.data.result;
      if (!item || !(Number(item.tid) > 0) || !item.dirName)
        throw new Error('QQ 音乐创建响应缺少歌单标识或名称，请刷新歌单');
      return {id: String(item.tid), title: item.dirName};
    }
    searchTypeMap = {
      song: 0,
      singer: 1,
      album: 2,
      playlist: 3,
      mv: 4,
    };
    getMusicUrl(mid: string, highQuality = false, track?: TrackFields) {
      return qqHttp.getMusicUrl(mid, highQuality, track);
    }
    searchSong(query: string) {
      return searchSongPage(query).then((result) => result.songs);
    }
    searchSongPage = searchSongPage;
    async user_subed_artist({offset = 0, limit = 100}: CollectionPage) {
      const response = await qqHttp.call(
        'music.concern.RelationList',
        'GetFollowSingerList',
        {From: offset, Size: limit, HostUin: ''},
        '歌手收藏',
        followedArtistsResponse,
      );
      const {req_0: result} = response;
      if (result.code !== 0)
        throw new Error(
          result.message || result.msg || `QQ 音乐歌手收藏加载失败（${result.code}）`,
        );
      if (!result.data) throw new Error('QQ 音乐歌手收藏响应缺少列表');
      const items = (result.data.List ?? []).map((artist) => {
        const mid = artist.singerMid || artist.MID;
        const name = artist.singerName || artist.Name;
        if (!mid || !name) throw new Error('QQ 音乐歌手收藏缺少名称或标识');
        return {mid, name, pic: artist.singerPic, is_follow: 1 as const};
      });
      return {items, hasMore: Boolean(result.data.HasMore ?? items.length === limit)};
    }
    user_subed_album({userId, cookies, offset = 0, limit = 10}: CollectionRequest) {
      if (cookies) {
        return fetch(
          `https://c.y.qq.com/fav/fcgi-bin/fcg_get_profile_order_asset.fcg?g_tk=5381&loginUin=${userId}&hostUin=0&format=json&inCharset=utf8&outCharset=utf-8&notice=0&platform=yqq.json&needNewCode=0&ct=20&cid=205360956&userid=${userId}&reqtype=2&sin=${offset}&ein=${offset + limit - 1}`,
          {
            headers: {
              Referer: 'https://y.qq.com/portal/profile.html',
              Cookie: cookies,
              UserAgent:
                'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/75.0.3770.80 Safari/537.36',
            },
          },
        )
          .then((e) => e.json().then((value) => responses.user_subed_album.parse(value)))
          .then((result) => {
            if (result.code !== 0)
              throw new Error(
                result.message || result.msg || `QQ 音乐专辑收藏加载失败（${result.code}）`,
              );
            if (!result.data?.albumlist) throw new Error('QQ 音乐专辑收藏响应缺少列表');
            return result.data.albumlist;
          });
      }
    }
    async artistFollowed(mid: string) {
      const session = await sessions.getSession();
      if (!session.musicKey) return false;
      const {req_0: result} = await qqHttp.call(
        'Concern.ConcernSystemServer',
        'cgi_qry_concern_status',
        {
          vec_userinfo: [{usertype: 1, userid: mid}],
          opertype: 5,
          encrypt_singerid: 1,
        },
        '艺人收藏状态',
        responses.artistStatus,
        session,
      );
      if (result.code !== 0 || !result.data?.map_singer_status)
        throw new Error('QQ 音乐艺人状态读取失败（' + result.code + '）');
      return Boolean(result.data.map_singer_status[mid]);
    }
    async like_artist({mid, isLike}: {mid: string; isLike: boolean}) {
      const session = await sessions.getSession();
      if (!session.musicKey) throw new Error('请先登录 QQ 音乐');
      const {req_0} = await qqHttp.call(
        'Concern.ConcernSystemServer',
        'cgi_concern_user_v2',
        {
          opertype: isLike ? 0 : 1,
          source: 0,
          userinfo: {usertype: 1, userid: mid},
          encrypt_singerid: 1,
        },
        '艺人收藏',
        responses.artistWrite,
        session,
      );
      return req_0;
    }
    search({
      keywords,
      page = 1,
      type = 'song',
    }: {
      keywords: string;
      page?: number;
      type?: 'song' | 'singer' | 'album' | 'playlist' | 'mv';
    }) {
      if (keywords) {
        const search_type = this.searchTypeMap[type];
        const body = JSON.stringify({
          data: {
            method: 'DoSearchForQQMusicDesktop',
            module: 'music.search.SearchCgiService',
            param: {
              search_type,
              query: keywords,
              page_num: page,
              num_per_page: 30,
            },
          },
        });
        const s = `https://u.y.qq.com/cgi-bin/musicu.fcg?_=${Date.now()}`;
        return fetch(s, {
          method: 'POST',
          body,
        })
          .then((response) => {
            if (!response.ok) throw new Error('QQ 音乐搜索 HTTP ' + response.status);
            return response.json().then((value) => responses.search.parse(value));
          })
          .then((response) => {
            if (response.code !== 0) throw new Error('QQ 音乐搜索失败：业务码 ' + response.code);
            if (response.data?.code !== 0)
              throw new Error('QQ 音乐搜索失败：业务码 ' + response.data?.code);
            if (!response.data.data?.body) throw new Error('QQ 音乐搜索响应缺少结果');
            return response.data.data.body;
          });
      }
    }
    search_users({keywords, page, limit}: {keywords: string; page: number; limit: number}) {
      return searchPublic('user', keywords, page, limit);
    }
    search_playlist({
      keywords,
      page = 0,
      limit = 30,
    }: {
      keywords: string;
      page?: number;
      limit?: number;
    }) {
      return searchPublic('songlist', keywords, page, limit);
    }
    artist_song(singerMid: string) {
      if (singerMid) {
        const body = JSON.stringify({
          comm: {
            cv: 4747474,
            ct: 24,
            format: 'json',
            inCharset: 'utf-8',
            outCharset: 'utf-8',
            notice: 0,
            platform: 'yqq.json',
            needNewCode: 1,
            uin: 0,
            g_tk_new_20200303: 5381,
            g_tk: 5381,
          },
          songList: {
            method: 'GetSingerSongList',
            param: {
              singerMid: singerMid,
              order: 1,
              begin: 0,
              num: 50,
            },
            module: 'musichall.song_list_server',
          },
        });
        const n = sign.getSecuritySign(body);
        return fetch(`https://u.y.qq.com/cgi-bin/musics.fcg?_=${Date.now()}&sign=${n}`, {
          body,
          method: 'POST',
        })
          .then((e) => e.json().then((value) => responses.artist_song.parse(value)))
          .then((e) => {
            const songList = e.songList.data.songList;
            if (songList === undefined) {
              return [];
            }
            return songList;
          });
      }
    }
    artist_mv(mid: TrackId) {
      if (mid) {
        return fetch(
          `http://c.y.qq.com/mv/fcgi-bin/fcg_singer_mv.fcg?g_tk=5381&loginUin=0&hostUin=0&format=json&inCharset=utf8&outCharset=utf-8&notice=0&platform=yqq&needNewCode=0&singermid=${mid}&order=time&begin=0&num=52&cid=205360581`,
        )
          .then((e) => e.json().then((value) => responses.artist_mv.parse(value)))
          .then((e) => e.data.list);
      }
    }
    album(mid: TrackId) {
      if (mid) {
        return fetch(
          `http://c.y.qq.com/v8/fcg-bin/fcg_v8_singer_album.fcg?format=json&platform=yqq&singermid=${mid}&order=time&begin=0&num=100&g_tk=5381&loginUin=0&hostUin=0&format=jsonp&inCharset=utf8&outCharset=utf-8&notice=0&platform=yqq&needNewCode=0`,
        )
          .then((e) => e.json().then((value) => responses.album.parse(value)))
          .then((e) => e.data.list);
      }
    }
    album_song(mid: TrackId) {
      if (mid) {
        return fetch(
          `http://c.y.qq.com/v8/fcg-bin/fcg_v8_album_info_cp.fcg?albummid=${mid}&g_tk=5381&loginUin=0&hostUin=0&format=json&inCharset=utf8&outCharset=utf-8&notice=0&platform=yqq&needNewCode=0`,
        )
          .then((e) => e.json().then((value) => responses.album_song.parse(value)))
          .then((e) => e.data);
      }
    }
    async setAlbumFavorite(mid: string, liked: boolean) {
      const session = await sessions.getSession();
      if (!session.musicKey || !session.musicId) throw new Error('请先登录 QQ 音乐');
      const album = await this.album_song(mid);
      const albumId = Number(album?.id);
      if (album?.mid !== mid || !Number.isSafeInteger(albumId) || albumId <= 0)
        throw new Error('QQ 音乐专辑详情缺少对应的数字标识');
      const {req_0: result} = await qqHttp.call(
        'music.musicasset.AlbumFavWrite',
        liked ? 'FavAlbum' : 'CancelFavAlbum',
        {v_albumId: [albumId]},
        '专辑收藏',
        responses.albumFavoriteWrite,
        session,
      );
      const code = result.code || result.data?.result;
      if (code || result.data?.v_failedAlbumId?.length)
        throw new Error(
          result.message || result.msg || 'QQ 音乐专辑收藏失败（' + (code || albumId) + '）',
        );
      if (!result.data) throw new Error('QQ 音乐未确认专辑收藏变更');
    }
    user_created_list(userId: TrackId) {
      if (userId) {
        return fetch(
          `https://c.y.qq.com/fav/fcgi-bin/fcg_get_profile_order_asset.fcg?g_tk=5381&loginUin=${userId}&hostUin=0&format=json&inCharset=utf8&outCharset=utf-8&notice=0&platform=yqq.json&needNewCode=0&ct=20&cid=205360956&userid=${userId}&reqtype=3&sin=0&ein=10`,
        )
          .then((result) => result.json())
          .then((value: unknown) => {
            const status = CatalogSchemas.parseResponse(QQMusicResponses.assetStatus, value);
            const code = status.code || status.subcode;
            if (code) {
              const reason = status.message || status.msg;
              throw new Error(
                'QQ 音乐拒绝读取收藏歌单（业务码 ' + code + '）' + (reason ? '：' + reason : ''),
              );
            }
            return CatalogSchemas.parseResponse(responses.user_created_list, value).data.cdlist;
          });
      }
    }
    async playlistDetail(id: TrackId) {
      const disstid = Number(id);
      if (!/^\d+$/.test(String(id)) || !Number.isSafeInteger(disstid) || disstid <= 0)
        throw new Error('QQ 音乐歌单标识无效');
      const key = {disstid};
      const {title, songs, next} = await playlistSongsPage(key, 0);
      let offset = next;
      while (offset !== undefined) {
        const page = await playlistSongsPage(key, offset);
        songs.push(...page.songs);
        offset = page.next;
      }
      return {title, songs};
    }
    async addPlaylistSong({
      mid,
      playlistId,
      dirId,
      accountId,
    }: {
      mid: string;
      playlistId: string;
      dirId: number;
      accountId: string;
    }) {
      const tid = Number(playlistId);
      if (!Number.isSafeInteger(tid) || tid <= 0 || (dirId >= 201 && dirId <= 206))
        throw new Error('QQ 音乐歌单标识无效');
      await this.writeSong(mid, accountId, {dirId, tid}, true);
    }
    async setFavorite(mid: string, liked: boolean, accountId: string) {
      await this.writeSong(mid, accountId, {dirId: 201}, liked);
      if ((await this.favoriteStatus(mid)) !== liked) throw new Error('QQ 音乐尚未确认喜爱状态');
    }
    private async writeSong(
      mid: string,
      accountId: string,
      target: {dirId: number; tid?: number},
      add: boolean,
    ) {
      const session = await sessions.getSession();
      if (!session.musicKey || session.musicId !== accountId) throw new Error('QQ 音乐账号已变更');
      const {req_0: detail} = await qqHttp.call(
        'music.pf_song_detail_svr',
        'get_song_detail_yqq',
        {song_mid: mid},
        '歌曲详情',
        QQMusicResponses.detailResponse,
        session,
      );
      if (detail?.code !== 0) throw new Error('QQ 音乐歌曲详情失败（' + detail?.code + '）');
      const track = detail.data?.track_info;
      const songId = Number(track?.id ?? track?.songid);
      const songType = track?.type;
      if (
        (track?.mid ?? track?.songmid) !== mid ||
        !Number.isSafeInteger(songId) ||
        songId <= 0 ||
        songType == null ||
        !Number.isInteger(songType) ||
        songType < 0
      )
        throw new Error('QQ 音乐歌曲详情缺少对应的歌曲标识或类型');
      const {req_0: result} = await qqHttp.call(
        'music.musicasset.PlaylistDetailWrite',
        add ? 'AddSonglist' : 'DelSonglist',
        {...target, bFmtUtf8: true, v_songInfo: [{songId, songType}]},
        add ? '加入歌单' : '移出歌单',
        QQMusicResponses.playlistWriteResponse,
        session,
      );
      if (
        result.code !== 0 ||
        (result.subcode != null && result.subcode !== 0) ||
        result.data?.retCode !== 0
      )
        throw new Error(
          result.message ||
            result.msg ||
            'QQ 音乐歌单写入失败（' +
              (result.code || result.subcode || result.data?.retCode) +
              '）',
        );
    }
    async song_comments({
      songid,
      pagesize = 10,
      pagenum,
    }: {
      songid: TrackId;
      pagesize?: number;
      pagenum?: number;
    }) {
      const result = await fetch(
        `https://c.y.qq.com/base/fcgi-bin/fcg_global_comment_h5.fcg?format=json&inCharset=utf8&outCharset=GB2312&notice=0&platform=yqq&needNewCode=0&cid=205360772&reqtype=2&biztype=1&topid=${songid}&cmd=8&needmusiccrit=0&pagenum=${pagenum ?? 0}&pagesize=${pagesize}`,
      );
      if (!result.ok) throw new Error('QQ 音乐评论 HTTP ' + result.status);
      return CatalogSchemas.parseResponse(responses.song_comments, await result.json());
    }
    async subscribe_playlist({
      id,
      op = 'subscribe',
    }: {
      id: TrackId;
      op?: 'subscribe' | 'unsubscribe';
    }) {
      const session = await sessions.getSession();
      if (!session.musicKey) throw new Error('请先登录 QQ 音乐');
      const body = new URLSearchParams({
        format: 'json',
        notice: '0',
        platform: 'yqq',
        needNewCode: '0',
        g_tk: String(session.token),
        dissid: String(id),
        from: '1',
        optype: op === 'subscribe' ? '1' : '2',
        utf8: '1',
      });
      return qqHttp.request(
        'https://c.y.qq.com/folder/fcgi-bin/fcg_qm_order_diss.fcg?g_tk=' + session.token,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            Cookie: session.cookies,
            Referer: 'https://y.qq.com/',
          },
          body: body.toString(),
        },
        '歌单收藏',
        responses.subscribe_playlist,
      );
    }
    search_suggest(query: string) {
      if (query) {
        return fetch(
          `http://c.y.qq.com/splcloud/fcgi-bin/smartbox_new.fcg?is_xml=0&format=jsonp&key=${query}&g_tk=5381&loginUin=0&hostUin=0&format=json&inCharset=utf8&outCharset=utf-8&notice=0&platform=yqq&needNewCode=0`,
        )
          .then((e) => e.json().then((value) => responses.search_suggest.parse(value)))
          .then((e) => e);
      }
    }
    getLyric(mid: TrackId) {
      return getLyric(mid);
    }
    async getMV(id: TrackId) {
      const files = await this.getMVFiles(id);
      if (!files?.length) {
        return null;
      }
      const {host, format_id, vid, filename} = files[0];
      return this.getMVUrl(host, format_id, vid, filename);
    }
    getMVUrl(host: string, formatId: number, vid: TrackId, filename: string) {
      return fetch(
        `http://vv.video.qq.com/getkey?otype=json&platform=11&format=${formatId}&vid=${vid}&filename=${filename}&appver=3.2.19.333`,
      )
        .then((e) => e.text())
        .then((e) => {
          const t = e.replace(/QZOutputJson=/gi, '').replace(/;/gi, '');
          return videoKey.parse(JSON.parse(t));
        })
        .then(({key}) => `${host}${filename}?vkey=${key}`);
    }
    getMVFiles(vid: TrackId) {
      return fetch(
        `http://vv.video.qq.com/getinfo?otype=json&appver=3.2.19.333&platform=11&defnpayver=1&vid=${vid}`,
      )
        .then((e) => e.text())
        .then((t) => {
          const n = t
            .replace(/QZOutputJson=/gi, '')
            .replace(/\]\}\};/g, ']}}')
            .replace(/;/, '');
          const r = videoFiles.parse(JSON.parse(n));
          const lnk = r.vl.vi[0].lnk;
          const url = r.vl.vi[0].ul.ui[0].url;
          const c = r.fl.fi;
          const u: {format_id: number; host: string; filename: string; vid: TrackId}[] = [];
          for (let a = r.vl.vi[0].cl.fc, s = c[c.length - 1].id, f = 1; f <= a; f++) {
            const l = `${lnk}.p${String(s % 10000)}.${f}.mp4`;
            const d: {
              format_id: number;
              host: string;
              filename: string;
              vid: TrackId;
            } = {
              format_id: s,
              host: url,
              filename: l,
              vid,
            };
            d.format_id = s;
            d.host = url;
            d.filename = l;
            d.vid = vid;
            u.push(d);
          }
          return u;
        });
    }
    getCookie(name: string, cookies: string) {
      let n;
      const r = cookies.replace(/[ ]/g, '');
      for (let i = r.split(';'), o = 0; o < i.length; o++) {
        const c = i[o].split('=');
        if (name === c[0]) {
          n = c[1];
          break;
        }
      }
      return n;
    }
  }
  return scope.guard(
    Object.assign(new QQMusicService(), {
      trackDetail: qqHttp.trackDetail,
      getSession: sessions.getSession,
      getWebSession: sessions.getWebSession,
      beginAccountSwitch: sessions.beginAccountSwitch,
      parseSession: sessions.parseSession,
      acceptWebSession: sessions.acceptWebSession,
      logout: sessions.logout,
      withSignal: (consumer: AbortSignal) => createQQCatalog(scope, sessions, consumer),
    }),
    ['acceptWebSession', 'logout'],
  );
}

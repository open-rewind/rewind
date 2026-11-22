import {NeteaseResponses} from '@openrewind/music/catalog';
import type {NeteaseHttp} from './http';
import type {CatalogTrackId as TrackId} from '@openrewind/music';
import md5 from './md5';

export function createAccount(http: NeteaseHttp) {
  const {responses} = NeteaseResponses;
  const login_out = function () {
    return http.cryptoRequest(responses.login_out, '/weapi/logout', {
      csrf_token: '',
    });
  };
  const login_cellphone = function (phone: string, password: string) {
    const credentials = {
      phone: phone,
      password: md5.hex_md5(password),
      rememberLogin: 'true',
    };
    return http.cryptoRequest(responses.login_cellphone, '/weapi/login/cellphone', credentials);
  };
  const login_email = function (username: string, password: string) {
    const credentials = {
      username: username,
      password: md5.hex_md5(password),
      rememberLogin: 'true',
    };
    return http.cryptoRequest(responses.login_email, '/weapi/login', credentials);
  };
  const login_refresh = async function () {
    const result = await http.eapiRequest(responses.login_refresh, '/api/login/token/refresh', {});
    if (result.code !== 200)
      throw new Error(result.message || result.msg || '网易云会话刷新失败（' + result.code + '）');
    return result;
  };
  const login_qr_key = () =>
    http.eapiRequest(responses.login_qr_key, '/api/login/qrcode/unikey', {type: 3});
  const login_qr_check = (key: string) =>
    http.eapiRequest(responses.login_qr_check, '/api/login/qrcode/client/login', {key, type: 3});
  const login_status = () =>
    http.eapiRequest(responses.login_status, '/api/w/nuser/account/get', {});
  const daily_signin = function (type = 0) {
    return http.eapiRequest(responses.daily_signin, '/api/point/dailyTask', {type});
  };
  const user_playlist = function (userId: TrackId) {
    return http.eapiRequest(responses.user_playlist, '/api/user/playlist', {
      offset: 0,
      uid: userId,
      limit: 1000,
    });
  };
  const user_detail = function (userId: TrackId) {
    return http.request(responses.user_detail, `/api/v1/user/detail/${userId}`, '');
  };
  const user_follows = function (userId: TrackId, offset = 0, limit = 30) {
    const query = `offset=${offset}&limit=${limit}`;
    const path = `/api/user/getfollows/${userId}`;
    return http.request(responses.user_follows, path, query);
  };
  const user_followeds = function (userId: TrackId, offset = 0, limit = 30) {
    const query = `userId=${userId}&offset=${offset}&limit=${limit}`;
    return http.request(responses.user_followeds, '/api/user/getfolloweds', query);
  };
  const likelist = function (userId?: TrackId) {
    return http.eapiRequest(responses.likelist, '/api/song/like/get', {uid: userId});
  };
  const like = function (options: {id: TrackId; isLike?: boolean}) {
    const requestedLike = options.isLike;
    const liked = requestedLike === undefined || requestedLike;
    const query = `trackId=${options.id}&like=${liked}`;
    return http.request(responses.like, '/api/radio/like', query);
  };
  const msg = function () {
    return http.eapiRequest(responses.msg, '/api/msg/private/users', {
      total: true,
      limit: 50,
      offset: 0,
    });
  };
  const msg_history = function ({userId, offset}: {userId: TrackId; offset?: number}) {
    return http.eapiRequest(responses.msg_history, '/api/msg/private/history', {
      userId,
      offset: offset ?? 0,
      limit: 50,
      total: true,
    });
  };
  const sublist_artist = function ({offset = 0, limit}: {offset?: number; limit?: number}) {
    return http.eapiRequest(responses.sublist_artist, '/api/artist/sublist', {
      offset,
      limit: limit ?? 1000,
    });
  };
  const sublist_album = function ({offset = 0, limit}: {offset?: number; limit?: number}) {
    return http.eapiRequest(responses.sublist_album, '/api/album/sublist', {
      offset,
      limit: limit ?? 30,
    });
  };
  const subcount = function () {
    return http.cryptoRequest(responses.subcount, '/weapi/subcount', {
      csrf_token: '',
    });
  };
  const sublist_artist_add = function ({id, op = 'sub'}: {id: TrackId; op?: 'sub' | 'unsub'}) {
    if (id) {
      const timestamp = Math.round(Date.now());
      const artistIds =
        op === 'sub'
          ? {
              artistId: id,
            }
          : {
              artistIds: [id],
            };
      const body = {
        csrf_token: '',
        ...artistIds,
      };
      return http.cryptoRequest(
        responses.sublist_artist_add,
        `/weapi/artist/${op}?timestamp=${timestamp}`,
        body,
      );
    }
  };
  const sublist_album_add = function ({id, op = 'sub'}: {id: TrackId; op?: 'sub' | 'unsub'}) {
    if (id) {
      const timestamp = Math.round(Date.now());
      const albumId = {
        id,
      };
      const body = {
        csrf_token: '',
        ...albumId,
      };
      return http.cryptoRequest(
        responses.sublist_album_add,
        `/weapi/album/${op}?timestamp=${timestamp}`,
        body,
      );
    }
  };
  const cloud = function (limit = 1000, offset = 0) {
    return http.eapiRequest(responses.cloud, '/api/v1/cloud/get', {limit, offset});
  };
  const listen_record = function (id: TrackId, type = 1) {
    const query = `uid=${id}&type=${type}&timestamp=${Date.now()}`;
    return http.request(responses.listen_record, '/api/v1/play/record', query);
  };
  const follow_user = async ({uid, type = 1}: {uid: TrackId; type?: number}) => {
    const csrf = await http.getCsrfToken();
    if (!uid || !csrf) {
      return;
    }
    return http.request(
      responses.follow_user,
      `/api/user/${type === 1 ? 'follow' : 'delfollow'}/${uid}`,
      `csrf_token=${csrf}`,
    );
  };
  const profile = function (id: TrackId) {
    return http.request(responses.profile, `/api/v1/user/detail/${id}`);
  };

  return {
    login_out,
    login_cellphone,
    login_email,
    login_refresh,
    login_qr_key,
    login_qr_check,
    login_status,
    daily_signin,
    user_playlist,
    user_detail,
    user_follows,
    user_followeds,
    likelist,
    like,
    msg,
    msg_history,
    sublist_artist,
    sublist_album,
    subcount,
    sublist_artist_add,
    sublist_album_add,
    cloud,
    listen_record,
    follow_user,
    profile,
  };
}

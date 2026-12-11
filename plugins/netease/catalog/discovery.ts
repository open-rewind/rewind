import {NeteaseResponses} from '@openrewind/music/catalog';
import type {NeteaseHttp} from './http';
import type {CatalogTrackId as TrackId} from '@openrewind/music';

export function createDiscovery(http: NeteaseHttp) {
  const {responses} = NeteaseResponses;
  const recommend_songs = async function () {
    const csrf = await http.getCsrfToken();
    const result = await http.cryptoRequest(
      responses.recommend_songs,
      '/weapi/v3/discovery/recommend/songs?csrf_token=' + (csrf || ''),
      {afresh: false},
    );
    return {
      ...result,
      recommend: result.code === 200 && result.data === null ? [] : result.data?.dailySongs,
    };
  };
  const recommend_dislike = function ({id, type}: {id: TrackId; type?: 'song' | 'playlist'}) {
    const query = `resId=${id}&resType=${(type === undefined ? 'song' : type) === 'song' ? 4 : 1000}`;
    return http.request(responses.recommend_dislike, 'api/v2/discovery/recommend/dislike', query);
  };
  const recommend_playlists = function () {
    return http.eapiRequest(
      responses.recommend_playlists,
      '/api/v1/discovery/recommend/resource',
      {},
    );
  };
  const personal_fm = function () {
    return http.cryptoRequest(responses.personal_fm, '/weapi/v1/radio/get', {limit: 3});
  };
  const radio_category = function () {
    return http.request(responses.radio_category, '/api/djradio/category/get');
  };
  const radio_sublist = function () {
    return http.eapiRequest(responses.radio_sublist, '/api/djradio/get/subed', {
      limit: 1000,
      offset: 0,
      total: true,
    });
  };
  const radio_detail = function ({
    id,
    offset = 0,
    limit = 30,
    asc,
  }: {
    id: TrackId;
    offset?: number;
    limit?: number;
    asc?: boolean | number;
  }) {
    const query = `radioId=${id}&offset=${offset}&limit=${limit}&asc=${asc === undefined ? 0 : asc}`;
    return http.request(responses.radio_detail, '/api/dj/program/byradio', query);
  };
  const radio_hot = function (offset = 0, limit = 30) {
    return http.request(
      responses.radio_hot,
      '/api/djradio/hot/v1',
      `offset=${offset}&limit=${limit}`,
    );
  };
  const heart_mode = function (options: {songId: TrackId; playlistId: TrackId}) {
    const songId = options.songId;
    return http.eapiRequest(responses.heart_mode, '/api/playmode/intelligence/list', {
      songId,
      type: 'fromPlayOne',
      playlistId: options.playlistId,
      startMusicId: songId,
      count: 1,
    });
  };
  const sub_new_songs = function (limit = 100) {
    const body = {
      limit: limit,
      startTimestamp: Date.now(),
    };
    return http.eapiRequest(responses.sub_new_songs, '/api/sub/artist/new/works/song/list', body);
  };
  const sub_new_mv = function (limit = 100) {
    const body = {
      limit: limit,
      startTimestamp: Date.now(),
    };
    return http.eapiRequest(responses.sub_new_mv, '/api/sub/artist/new/works/mv/list', body);
  };

  return {
    recommend_songs,
    recommend_dislike,
    recommend_playlists,
    personal_fm,
    radio_category,
    radio_sublist,
    radio_detail,
    radio_hot,
    heart_mode,
    sub_new_songs,
    sub_new_mv,
  };
}

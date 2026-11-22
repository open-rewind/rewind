import {NeteaseResponses} from '@openrewind/music/catalog';
import type {NeteaseHttp} from './http';
import type {CatalogTrackId as TrackId} from '@openrewind/music';

export function createCatalog(http: NeteaseHttp) {
  const {responses} = NeteaseResponses;
  interface SearchRequest {
    keywords: string;
    type?: number;
    limit?: number;
    offset?: number;
  }
  const search = function ({keywords, type = 1, limit = 30, offset = 0}: SearchRequest) {
    return http.cryptoRequest(responses.search, '/weapi/search/get', {
      s: keywords.replace(' ', ''),
      type,
      limit,
      offset,
    });
  };
  const cloud_search = function ({keywords, type = 1, limit = 30, offset = 0}: SearchRequest) {
    return http.cryptoRequest(responses.cloud_search, '/weapi/cloudsearch/pc', {
      s: keywords,
      type: type || 1,
      limit: limit || 30,
      offset: offset || 0,
      total: true,
    });
  };
  const search_suggest = function (query: string) {
    const queryString = `s=${query}`;
    return http.request(responses.search_suggest, '/api/search/suggest/web', queryString);
  };
  const artist = function (id: TrackId) {
    if (id) {
      return http.request(responses.artist, `/api/artist/${id}`, '');
    }
  };
  const artist_album = function (id: TrackId) {
    return http.request(
      responses.artist_album,
      `/api/artist/albums/${id}`,
      'total=true&offset=0&limit=100',
    );
  };
  const artist_mv = function (id: TrackId) {
    const query = `artistId=${id}&total=true&offset=0&limit=100`;
    return http.request(responses.artist_mv, '/api/artist/mvs', query);
  };
  const album = function (id: TrackId) {
    return http.request(responses.album, `/api/album/${id}`, '');
  };
  const charts = function () {
    return http.request(responses.charts, '/api/toplist', '');
  };

  return {search, cloud_search, search_suggest, artist, artist_album, artist_mv, album, charts};
}

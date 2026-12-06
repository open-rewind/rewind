import * as z from 'zod/mini';
import {album, artist, id, response, track} from './schemas';
const optional = z.optional;
const string = optional(z.string());
const number = optional(z.number());
export const qqTrack = z.extend(track, {singer: optional(z.array(artist)), album: optional(album)});
const entity = z.looseObject({
  id: optional(id),
  mid: string,
  v_id: string,
  name: string,
  singerPic: string,
  singerName: string,
  albumNum: number,
  albumName: string,
  albumPic: string,
  publicTime: string,
  dissname: string,
  imgurl: string,
  song_count: number,
  creator: optional(z.looseObject({name: string})),
  duration: number,
  mv_name: string,
  mv_pic_url: string,
  albumname: string,
  albummid: string,
  singername: string,
  singermid: string,
  singernum: number,
  pic: string,
  singerid: optional(id),
  is_follow: number,
  albumid: optional(id),
  singer_mid: string,
});
export const qqPlaylist = z.looseObject({
  id: optional(id),
  dissid: optional(id),
  dirid: optional(id),
  title: string,
  name: string,
  type: number,
  subtitle: string,
  picurl: string,
  picurl2: string,
  dissname: string,
  imgurl: string,
  logo: string,
  songnum: number,
  song_count: number,
  songlist: optional(z.array(qqTrack)),
  desc: string,
  creator: optional(z.looseObject({name: string, uin: optional(id)})),
});
const page = z.looseObject({list: z.array(entity), total: number, totalnum: number});
const followedArtist = z.looseObject({
  singerMid: string,
  MID: string,
  singerName: string,
  Name: string,
  singerPic: string,
});
export const followedArtistsResponse = response({
  req_0: response({
    data: optional(
      z.looseObject({
        List: optional(z.array(followedArtist)),
        HasMore: optional(z.union([z.boolean(), z.number()])),
      }),
    ),
  }),
});
const directory = z.looseObject({
  tid: id,
  dirId: z.number(),
  dirName: z.string(),
  picUrl: string,
  songNum: number,
});
export const ownedPlaylistsResponse = response({
  req_0: response({
    data: optional(
      z.looseObject({
        v_playlist: z.array(z.extend(directory, {uin: id, invalid: optional(z.boolean())})),
      }),
    ),
  }),
});
export const createPlaylistResponse = response({
  req_0: response({
    data: optional(z.looseObject({retCode: z.number(), result: optional(directory)})),
  }),
});
export const playlistWriteResponse = response({
  req_0: response({data: optional(z.looseObject({retCode: z.number()}))}),
});
export const favoriteStatusResponse = response({
  req_0: response({data: optional(z.looseObject({m_fan: z.record(z.string(), z.boolean())}))}),
});
export const playlistSongsResponse = response({
  req_0: response({
    data: optional(
      response({
        subcode: number,
        dirinfo: optional(z.looseObject({title: string})),
        songlist: z.array(qqTrack),
        total_song_num: z.number(),
      }),
    ),
  }),
});
export const searchBody = z.looseObject({
  song: optional(z.looseObject({list: z.array(qqTrack)})),
  singer: optional(page),
  album: optional(page),
  mv: optional(page),
  playlist: optional(page),
});
export const searchResponse = response({
  data: optional(
    z.looseObject({code: z.number(), data: optional(z.looseObject({body: optional(searchBody)}))}),
  ),
});
const mid = z.looseObject({result: z.number(), purl: z.string()});
export const detailResponse = response({
  req_0: optional(
    z.looseObject({
      code: z.number(),
      data: optional(z.looseObject({track_info: optional(qqTrack)})),
    }),
  ),
});
const cdn = z.looseObject({sip: optional(z.array(z.string()))});
export const cdnResponse = response({
  req_0: optional(z.looseObject({code: z.number(), data: optional(cdn)})),
});
export const audioResponse = response({
  req_0: optional(
    z.looseObject({
      code: z.number(),
      data: optional(
        z.looseObject({sip: optional(z.array(z.string())), midurlinfo: optional(z.array(mid))}),
      ),
    }),
  ),
  req: optional(z.looseObject({data: optional(cdn)})),
});
const suggestion = z.looseObject({id: optional(id), mid: string, name: z.string(), singer: string});
const suggestions = z.looseObject({itemlist: z.array(suggestion)});
export const qqComment = z.looseObject({
  commentid: optional(id),
  rootcommentcontent: z.pipe(
    z.string(),
    z.transform((text) => text.replace(/\\n/g, '\n')),
  ),
  nick: z.string(),
  avatarurl: z.string(),
  time: z.number(),
  uin: optional(id),
  praise_num: number,
});
const comments = z.looseObject({commentlist: z.array(qqComment), commenttotal: z.number()});
export const assetStatus = response({subcode: number});
export const responses = {
  user_subed_album: response({
    data: optional(z.looseObject({albumlist: optional(z.array(entity))})),
  }),
  albumFavoriteWrite: response({
    req_0: response({
      data: optional(
        z.looseObject({
          result: number,
          v_failedAlbumId: optional(z.array(id)),
        }),
      ),
    }),
  }),
  artistWrite: response({req_0: response({})}),
  artistStatus: response({
    req_0: response({
      data: optional(
        z.looseObject({
          map_singer_status: z.record(z.string(), z.union([z.boolean(), z.number()])),
        }),
      ),
    }),
  }),
  search: searchResponse,
  search_playlist: response({data: page}),
  publicSearch: response({
    'music.search.SearchCgiService': response({
      data: optional(
        z.looseObject({
          body: z.looseObject({
            songlist: optional(page),
            user: optional(
              z.extend(page, {
                list: z.array(
                  z.extend(entity, {
                    title: z.string().check(z.minLength(1)),
                    encrypt_uin: z.string().check(z.minLength(1)),
                    fans_title: string,
                  }),
                ),
              }),
            ),
          }),
          meta: z.looseObject({ret: z.number(), is_filter: number, sum: number, nextpage: number}),
        }),
      ),
    }),
  }),
  artist_song: response({
    songList: z.looseObject({
      data: z.looseObject({songList: optional(z.array(z.looseObject({songInfo: qqTrack})))}),
    }),
  }),
  artist_mv: response({data: page}),
  album: response({data: page}),
  album_song: response({
    data: z.looseObject({
      id: optional(id),
      mid: string,
      list: z.array(qqTrack),
      name: string,
      desc: string,
      aDate: string,
      singername: string,
      singermid: string,
      company: string,
    }),
  }),
  user_created_list: response({data: z.looseObject({cdlist: z.array(qqPlaylist)})}),
  subscribe_playlist: response({}),
  song_comments: response({
    comment: optional(comments),
    hot_comment: optional(comments),
    morecomment: number,
    subcode: number,
  }),
  search_suggest: response({
    data: optional(
      z.looseObject({
        song: optional(suggestions),
        singer: optional(suggestions),
        album: optional(suggestions),
      }),
    ),
  }),
};
export const lyricResponse = z.looseObject({lyric: z.string(), trans: z.string()});
export const videoKey = z.looseObject({key: z.string()});
export const videoFiles = z.looseObject({
  vl: z.looseObject({
    vi: z.array(
      z.looseObject({
        lnk: z.string(),
        ul: z.looseObject({ui: z.array(z.looseObject({url: z.string()}))}),
        cl: z.looseObject({fc: z.number()}),
      }),
    ),
  }),
  fl: z.looseObject({fi: z.array(z.looseObject({id: z.number()}))}),
});

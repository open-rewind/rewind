import {expect, test} from '@jest/globals';
import {CatalogSchemas, NeteaseResponses} from '@openrewind/music/catalog';
const {responses} = NeteaseResponses;
const {parseResponse} = CatalogSchemas;

test('艺人热门歌曲允许平台未分类的专辑，仍校验专辑类型', () => {
  const hotSongs = [{id: 1, name: '歌曲', album: {id: 2, type: null}}];
  const payload = {code: 200, artist: {id: 30285508, name: '王玉萌'}, hotSongs};
  expect(responses.artist.parse(payload).hotSongs).toEqual(hotSongs);
  expect(() =>
    responses.artist.parse({
      ...payload,
      hotSongs: [{...hotSongs[0], album: {id: 2, type: 5}}],
    }),
  ).toThrow();
});

test('歌单、榜单与私人电台保留平台合法空字段，仍拒绝错误类型', () => {
  const playlist = {id: 1, name: '歌单', title: null, creator: null};
  expect(responses.topPlaylist.parse({code: 200, playlists: [playlist]}).playlists).toEqual([
    playlist,
  ]);
  expect(responses.charts.parse({code: 200, list: [playlist]}).list).toEqual([playlist]);
  const song = {id: 1, name: '歌曲', transName: null};
  expect(responses.personal_fm.parse({code: 200, data: [song]}).data).toEqual([song]);
  expect(() =>
    responses.topPlaylist.parse({code: 200, playlists: [{...playlist, title: 42}]}),
  ).toThrow();
  expect(() =>
    responses.charts.parse({code: 200, list: [{...playlist, creator: 'broken'}]}),
  ).toThrow();
  expect(() =>
    responses.personal_fm.parse({code: 200, data: [{...song, transName: 42}]}),
  ).toThrow();
});

test('云盘保留歌曲缺失的歌手列表与歌手名', () => {
  const entries = [null, [{id: 0, name: null}]].map((ar) => ({
    songId: 1,
    songName: '歌曲',
    artist: '',
    album: '',
    simpleSong: {id: 1, ar},
  }));
  const value = {code: 200, data: entries};
  expect(responses.cloud.parse(value)).toEqual(value);
  expect(() =>
    responses.cloud.parse({code: 200, data: [{...entries[0], simpleSong: {ar: 'broken'}}]}),
  ).toThrow();
});

test('电台节目保留主曲目专辑的空类型和数字类型', () => {
  const entry = {id: 1, mainSong: {id: 2, album: {name: '节目', type: null}}};
  const numeric = {...entry, mainSong: {...entry.mainSong, album: {type: 0}}};
  const value = {code: 200, programs: [entry, numeric]};
  expect(responses.radio_detail.parse(value)).toEqual(value);
  expect(() =>
    responses.radio_detail.parse({
      code: 200,
      programs: [{...entry, mainSong: {album: {type: []}}}],
    }),
  ).toThrow();
});

test('外部响应校验保留业务错误、未知字段与原始歌曲字段', () => {
  expect(responses.freeMusicUrl.parse({code: -460, message: '拒绝'})).toEqual({
    code: -460,
    message: '拒绝',
  });
  const response = {
    code: 200,
    result: {songs: [{id: 1, name: '歌曲', opaque: {value: 0}}], songCount: 1},
    extra: false,
  };
  expect(responses.search.parse(response)).toEqual(response);
  expect(responses.freeMusicUrl.parse({code: 200, data: [{code: -110, url: null}]})).toEqual({
    code: 200,
    data: [{code: -110, url: null}],
  });
});

test('音源未返回地址时保留空格式与歌曲状态码，仍拒绝数字格式', () => {
  const item = {code: -110, type: null, url: null};
  const response = {code: 200, data: [item]};
  expect(responses.musicUrl.parse(response)).toEqual(response);
  expect(() => responses.musicUrl.parse({...response, data: [{...item, type: 42}]})).toThrow();
});

test('畸形响应在网络边界失败，不以类型断言传入业务', () => {
  expect(() => responses.search.parse({result: {songs: []}})).toThrow();
  expect(() => responses.search.parse({code: 200, result: {songs: 'broken'}})).toThrow();
  expect(() => responses.freeMusicUrl.parse({code: 200, data: [{url: 42}]})).toThrow();
});
test('专辑搜索保留服务实际返回的空发行公司，不拒绝有效专辑结果', () => {
  const value = {
    code: 200,
    result: {albumCount: 1, albums: [{id: 1, name: 'Hello', company: null}]},
  };
  expect(responses.search.parse(value)).toEqual(value);
});
test('搜索建议保留歌手的空图片和翻译字段，歌曲及专辑内歌手同样可读取', () => {
  const artist = {id: 977173, name: '3Bangz', picUrl: null, trans: null};
  const value = {
    code: 200,
    result: {
      artists: [artist],
      songs: [{id: 538920912, name: '习惯你', artists: [artist]}],
      albums: [{id: 37641443, name: '习惯你', artist}],
    },
  };
  expect(responses.search_suggest.parse(value)).toEqual(value);
  expect(() =>
    responses.search_suggest.parse({
      code: 200,
      result: {artists: [{...artist, picUrl: 42}]},
    }),
  ).toThrow();
});
test('响应校验向界面给出简短错误，同时保留原始校验原因', () => {
  try {
    parseResponse(responses.search, {code: 200, result: {songs: 'broken'}});
    throw new Error('应当拒绝畸形歌曲列表');
  } catch (error) {
    expect(error).toBeInstanceOf(Error);
    expect(error).toMatchObject({
      message: '服务响应格式无效',
      cause: expect.objectContaining({issues: expect.any(Array)}),
    });
  }
});
test('网易云 MV 搜索零结果允许原始 null 列表', () => {
  const value = {code: 200, result: {hlWords: null, mvCount: 0, mvs: null}};
  expect(responses.search.parse(value)).toEqual(value);
});
test('用户搜索在结果进入列表前校验昵称', () => {
  expect(() =>
    responses.search.parse({code: 200, result: {userprofiles: [{userId: 1}]}}),
  ).toThrow();
  const profile = {userId: 1, nickname: '用户'};
  expect(
    responses.search.parse({code: 200, result: {userprofiles: [profile]}}).result?.userprofiles,
  ).toEqual([profile]);
});
test('保留平台返回的空消息与歌单摘要中的空 tracks，业务拒绝仍保留状态码', () => {
  expect(responses.login_refresh.parse({code: 400, message: null, msg: null})).toEqual({
    code: 400,
    message: null,
    msg: null,
  });
  const response = {code: 200, playlist: [{id: 1, name: '歌单', tracks: null}]};
  expect(responses.user_playlist.parse(response)).toEqual(response);
});
test('歌单中的缺失歌手和专辑名不阻止其余歌曲显示，原始字段保留', () => {
  const value = {
    code: 200,
    playlist: {
      id: 1,
      subscribed: null,
      tracks: [
        {id: 1, name: '正常歌曲', ar: [{name: '歌手'}]},
        {id: 2, name: '元数据不完整', ar: [{id: 0, name: null}], al: {id: 0, name: null}},
      ],
      trackIds: [{id: 1}, {id: 2}],
    },
  };
  expect(responses.playlist_detail.parse(value)).toEqual(value);
});
test('已删除回复的空内容不阻止评论列表读取，保留平台删除状态', () => {
  const value = {
    code: 200,
    total: 1,
    comments: [
      {
        commentId: 1,
        content: '当前评论',
        time: 1,
        user: {userId: 1},
        beReplied: [{content: null, status: -5, user: {userId: 2}}],
      },
    ],
  };
  expect(responses.comment.parse(value)).toEqual(value);
});

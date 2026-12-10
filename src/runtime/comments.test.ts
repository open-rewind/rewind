// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {jest} from '@jest/globals';
import type {NeteaseCatalog, QQMusicCatalog, Track} from '@openrewind/music';
import {neteaseComments} from '../../plugins/netease/sourceComments';
import {qqComments} from '../../plugins/qqmusic/sourceComments';
const options = {signal: new AbortController().signal};
const track: Track = {ref: {sourceId: 'music', trackId: 'mid'}, title: '歌', artists: []};
test('QQ 按数字歌曲 ID 与页码读取，转换秒时间戳，末页没有下页游标', async () => {
  const item = {rootcommentcontent: '原文', nick: '作者', time: 1745000000, avatarurl: 'avatar'};
  const song_comments = jest.fn<QQMusicCatalog['song_comments']>(async ({pagenum}) => ({
    code: 0,
    morecomment: pagenum === 0 ? 1 : 0,
    comment: {commenttotal: 31, commentlist: [item]},
  }));
  const comments = qqComments(() => ({song_comments}));
  const song = {...track, catalogTrack: {songid: 123, id: 'qq-mid'}};
  const page = await comments.list(song, options);
  expect(page.items[0]).toMatchObject({content: '原文', timestampMs: 1745000000000});
  expect(page.cursor).toBe('1');
  expect((await comments.list(song, {...options, cursor: page.cursor})).cursor).toBeUndefined();
  expect(song_comments.mock.calls.map(([arg]) => [arg.songid, arg.pagenum])).toEqual([
    [123, 0],
    [123, 1],
  ]);
  await expect(comments.list(track, options)).rejects.toThrow('缺少 QQ 音乐评论标识');
  song_comments.mockResolvedValueOnce({code: 0, subcode: 2001});
  await expect(comments.list(song, options)).rejects.toThrow('QQ 音乐评论业务码 2001');
  song_comments.mockResolvedValueOnce({code: 42, msg: '稍后再试'});
  await expect(comments.list(song, options)).rejects.toThrow('稍后再试');
  expect(comments.post).toBeUndefined();
});
test('网易云歌曲与电台分别读写评论，回复保留作者页面与时间单位', async () => {
  const item = {
    commentId: 2,
    content: '原文',
    time: 42,
    user: {userId: 4, nickname: '作者'},
    beReplied: [{content: null, user: {userId: 5}}],
  };
  const response = {code: 200, comments: [item], hotComments: [item], total: 4, more: true};
  const comment = jest.fn(async () => response);
  const comment_radio = jest.fn(async () => ({...response, more: false}));
  const comment_add = jest.fn(async () => ({code: 200, comment: item}));
  const api = {comment, comment_radio, comment_add} as unknown as NeteaseCatalog;
  const comments = neteaseComments(() => api);
  const song = {...track, ref: {...track.ref, trackId: '12'}};
  const p = await comments.list(song, options);
  expect(p.cursor).toBe('1');
  expect(p.hot?.[0]).toMatchObject({
    timestampMs: 42,
    authorPage: {id: 'UserPage', params: {sourceId: 'org.openrewind.netease', id: '4'}},
    replies: [
      {authorPage: {id: 'UserPage', params: {sourceId: 'org.openrewind.netease', id: '5'}}},
    ],
  });
  await comments.list(song, {...options, cursor: p.cursor});
  expect(comment).toHaveBeenLastCalledWith({id: '12', offset: 1});
  const radio = {...song, catalogTrack: {rid: 17}};
  expect((await comments.list(radio, options)).hot).toEqual([]);
  await comments.post!(radio, '评论', options);
  expect(comment_add).toHaveBeenCalledWith({id: 17, text: '评论', radio: true});
});

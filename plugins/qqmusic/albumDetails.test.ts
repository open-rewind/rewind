// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {expect, jest, test} from '@jest/globals';
import {Context} from '@openrewind/core';
import {createRequestScope} from '../../src/host/shared/requests';
import {qqAlbumDetails} from './albumDetails';
import type {QQSessionStore} from './catalog/session';

jest.unstable_mockModule('../../src/host/shared/platformNative', () => ({platformCrypto: {}}));
const {createQQCatalog} = await import('./catalog/api');

const session = {
  musicKey: 'test',
  musicId: '123',
  cookies: 'qqmusic_key=test',
  token: 1,
  loginType: 2,
};
const sessions: QQSessionStore = {
  getGuid: jest.fn<QQSessionStore['getGuid']>(),
  getSession: async () => session,
  getWebSession: jest.fn<QQSessionStore['getWebSession']>(),
  beginAccountSwitch: jest.fn<QQSessionStore['beginAccountSwitch']>(),
  parseSession: jest.fn<QQSessionStore['parseSession']>(),
  acceptWebSession: jest.fn<QQSessionStore['acceptWebSession']>(),
  logout: jest.fn<QQSessionStore['logout']>(),
  withScope: () => sessions,
};

function albumFavorite() {
  const scope = createRequestScope(new Context());
  const catalog = (signal?: AbortSignal) => createQQCatalog(scope, sessions, signal);
  return qqAlbumDetails('org.openrewind.qqmusic', catalog(), catalog).favorite!;
}

test.each([
  [true, 'FavAlbum'],
  [false, 'CancelFavAlbum'],
])('QQ 专辑收藏 %s 使用同一张专辑的数字标识', async (liked, method) => {
  const fetch = jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(Response.json({code: 0, data: {id: 456, mid: 'album', list: []}}))
    .mockResolvedValueOnce(Response.json({code: 0, req_0: {code: 0, data: {result: 0}}}));
  await albumFavorite().set('album', liked, new AbortController().signal);
  expect(JSON.parse(String(fetch.mock.calls[1][1]?.body))).toMatchObject({
    comm: {uin: '123'},
    req_0: {module: 'music.musicasset.AlbumFavWrite', method, param: {v_albumId: [456]}},
  });
});

test('QQ 拒绝写入不匹配的专辑并报告平台拒绝的专辑', async () => {
  const fetch = jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(Response.json({code: 0, data: {id: 456, mid: 'different', list: []}}))
    .mockResolvedValueOnce(Response.json({code: 0, data: {id: 456, mid: 'album', list: []}}))
    .mockResolvedValueOnce(
      Response.json({
        code: 0,
        req_0: {code: 0, data: {result: 0, v_failedAlbumId: [456]}},
      }),
    );
  const favorite = albumFavorite();
  const {signal} = new AbortController();
  await expect(favorite.set('album', true, signal)).rejects.toThrow('数字标识');
  expect(fetch).toHaveBeenCalledTimes(1);
  await expect(favorite.set('album', true, signal)).rejects.toThrow('专辑收藏失败');
});

// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {expect, jest, test} from '@jest/globals';
import type {MusicAccount, MusicSource, SourceCollectionFavorite} from '@openrewind/music';

const emit = jest.fn();
jest.unstable_mockModule('../../rewind-ui/events', () => ({emitter: {emit}}));
const {albumFavoritesFor} = await import('./albumFavoriteState');

function setup() {
  emit.mockClear();
  let userId = 'first';
  const listeners = new Set<() => void>();
  const account: MusicAccount = {
    id: 'music',
    page: 'login',
    snapshot: () => ({loginProfile: {userId}}),
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  const has = jest.fn<SourceCollectionFavorite['has']>().mockResolvedValue(false);
  const set = jest.fn<SourceCollectionFavorite['set']>().mockResolvedValue(undefined);
  const source: MusicSource = {
    id: account.id,
    name: '测试音源',
    albumDetails: {read: async () => ({tracks: []}), favorite: {has, set}},
    search: async () => ({tracks: []}),
    resolve: async () => {
      throw new Error('未使用');
    },
  };
  const session = albumFavoritesFor(source, account)!;
  return {
    account,
    source,
    session,
    has,
    set,
    switchAccount(next: string) {
      userId = next;
      listeners.forEach((listen) => listen());
    },
  };
}

test('复用收藏列表，重复点按只写入一次，迟到的旧列表不能撤销写入', async () => {
  const {account, source, session, has, set} = setup();
  const revision = session.revision;
  session.rememberPage([{id: 'album'}], revision);
  await session.read('album');
  expect(has).not.toHaveBeenCalled();
  expect(albumFavoritesFor(source, account)).toBe(session);
  const writing = session.toggle('album');
  expect(session.snapshot('album')).toMatchObject({liked: true, busy: 'write'});
  await session.toggle('album');
  await writing;
  session.rememberPage([{id: 'album'}], revision);
  expect(set).toHaveBeenCalledTimes(1);
  expect(set).toHaveBeenCalledWith('album', false, expect.any(AbortSignal));
  expect(session.snapshot('album').liked).toBe(false);
  expect(emit).toHaveBeenCalledWith('AlbumCollectionChanged', {
    sourceId: source.id,
    accountId: 'first',
    albumId: 'album',
    liked: false,
  });
});

test('平台写入失败保留原状态，重试先读取平台状态', async () => {
  const {session, has, set} = setup();
  await session.read('album');
  set.mockRejectedValueOnce(new Error('收藏请求失败'));
  await session.toggle('album');
  expect(session.snapshot('album')).toMatchObject({liked: false, error: '收藏请求失败'});
  has.mockResolvedValueOnce(true);
  await session.read('album', true);
  expect(session.snapshot('album')).toMatchObject({liked: true});
  expect(session.snapshot('album').error).toBeUndefined();
  expect(set).toHaveBeenCalledTimes(1);
});

test('换账号取消旧写入，返回原账号重新读取', async () => {
  const {session, source, account, has, set, switchAccount} = setup();
  await session.read('album');
  let finish!: () => void;
  set.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const writing = session.toggle('album');
  switchAccount('second');
  const second = albumFavoritesFor(source, account)!;
  expect(second.snapshot('album').liked).toBeUndefined();
  expect(set.mock.calls[0][2].aborted).toBe(true);
  finish();
  await writing;
  expect(emit).not.toHaveBeenCalled();
  switchAccount('first');
  const current = albumFavoritesFor(source, account)!;
  expect(current).not.toBe(session);
  await current.read('album');
  expect(has).toHaveBeenCalledTimes(2);
});

// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {afterEach, expect, jest, test} from '@jest/globals';
import {Context} from '@openrewind/core';
import keys from '../host/shared/rewind-ui/storage/keys';
import {apply as registerMusicServices} from '../host/music-services';
import {bindContext} from '../host/shared/rewind-ui/runtime';

// Jest 的 ESM 加载器保留 CJS default 层，仍使用库本身的存储实现。
const ActualStorage = jest.requireActual<{default: typeof import('react-native-storage').default}>(
  'react-native-storage',
).default;
jest.unstable_mockModule('react-native-storage', () => ({default: ActualStorage}));
const storageModule = await import('../host/shared/rewind-ui/storage');
const {openCatalogAccount, preservePlaylistOrder} =
  await import('../host/shared/catalog-ui/accounts');
const {default: users} = await import('../host/shared/catalog-ui/storage/users');

const contexts: Context[] = [];
const stops: (() => Promise<void>)[] = [];

test('刷新歌单保留同组的播放顺序，更换歌单后采用平台返回的成员', () => {
  const previous = [{id: 2}, {id: 1}];
  const same = [{id: '1', name: '新名称'}, {id: '2'}];
  expect(preservePlaylistOrder(previous, same, true, (item) => item.id)).toEqual([
    same[1],
    same[0],
  ]);
  const changed = [{id: '1'}, {id: '3'}];
  expect(preservePlaylistOrder(previous, changed, true, (item) => item.id)).toEqual(changed);
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((complete) => {
    resolve = complete;
  });
  return {promise, resolve};
}

async function openStorage() {
  const ctx = new Context();
  contexts.push(ctx);
  const values = new Map<string, unknown>();
  const read = jest
    .fn<(key: string) => Promise<unknown>>()
    .mockImplementation(async (key) => values.get(key));
  const write = jest
    .fn<(key: string, value: unknown) => Promise<void>>()
    .mockImplementation(async (key, value) => {
      values.set(key, value);
    });
  ctx.provide('storage', {
    async get<T>(key: string, fallback: T): Promise<T> {
      const value = await read(key);
      return value === undefined ? fallback : (value as T);
    },
    set: write,
    async delete(key: string) {
      values.delete(key);
    },
  });
  const stop = await storageModule.initializeStorage(ctx);
  stops.push(stop);
  return {ctx, instance: storageModule.storage, stop, read, write, values};
}

afterEach(async () => {
  for (const stop of stops.splice(0)) await stop();
  for (const ctx of contexts.splice(0)) await ctx.fiber.dispose();
});

test('停用后迟到的读取拒绝交付，重新初始化不会复活旧存储引用', async () => {
  const previous = await openStorage();
  const read = deferred<unknown>();
  previous.read.mockReturnValueOnce(read.promise);
  const result = expect(previous.instance.load({key: keys.settings})).rejects.toThrow(
    '界面存储已停止',
  );
  await previous.stop();
  const current = await openStorage();
  read.resolve(JSON.stringify({rawData: {old: true}}));
  await result;
  expect(() => previous.instance.save({key: keys.settings, data: {old: true}})).toThrow(
    '界面存储已停止',
  );
  await current.instance.save({key: keys.settings, data: {current: true}});
  expect(await current.instance.load({key: keys.settings})).toEqual({current: true});
});

test('音源停用时结清已开始的账号写入并拒绝排队中的写入', async () => {
  const source = await openStorage();
  source.values.set('catalog-account', {
    loginProfile: {userId: 1, nickname: '网易资料'},
    likes: [10],
  });
  async function activate() {
    let account!: Awaited<ReturnType<typeof openCatalogAccount>>;
    const fiber = source.ctx.extend({pluginId: 'org.openrewind.netease'}).use({
      inject: ['storage'],
      async apply(ctx: Context) {
        account = await openCatalogAccount(ctx, {
          key: 'netEase',
          page: 'login',
        });
      },
    });
    await fiber.await();
    return {fiber, account};
  }
  const {fiber, account} = await activate();
  expect(account.snapshot()).toMatchObject({
    loginProfile: {userId: 1, nickname: '网易资料'},
    likes: [10],
  });
  const pending = deferred<void>();
  const entered = deferred<void>();
  source.write.mockImplementationOnce(async (key, value) => {
    entered.resolve();
    await pending.promise;
    source.values.set(key, value);
  });
  const first = account.update((current) => ({...current, loginProfile: undefined}));
  await entered.promise;
  const queued = expect(account.update((current) => ({...current, likes: [99]}))).rejects.toThrow(
    '音源账号存储已停止',
  );
  const closing = fiber.dispose();
  pending.resolve();
  await Promise.all([first, queued, closing]);
  const restarted = await activate();
  expect(restarted.account.snapshot().loginProfile).toBeUndefined();
  expect(restarted.account.snapshot().likes).toEqual([10]);
});

test('更换登录账号清除旧歌单与喜欢，写入失败保留原账号', async () => {
  const {ctx, instance, values, write} = await openStorage();
  ctx.provide('rewindUi', {storage: instance});
  registerMusicServices(ctx);
  const release = bindContext(ctx);
  try {
    const account = await openCatalogAccount(ctx, {key: 'netEase', page: 'login'});
    ctx.catalogAccounts.register(account);
    const own = {userId: 1, nickname: '本人'};
    const guest = {userId: 2, nickname: '其他用户'};
    await users.saveLoginProfile(own, 'netEase');
    await users.saveUserPlayList([{id: 10}], 'netEase');
    await users.saveUserLikeList([11], 'netEase');

    write.mockRejectedValueOnce(new Error('磁盘写入失败'));
    await expect(users.saveLoginProfile(guest, 'netEase')).rejects.toThrow('磁盘写入失败');
    expect(account.snapshot()).toMatchObject({loginProfile: own, playlists: [{id: 10}]});

    await users.saveLoginProfile(guest, 'netEase');
    expect(values.get('catalog-account')).toMatchObject({
      loginProfile: guest,
      playlists: undefined,
      likes: undefined,
    });
    await users.clearLoginProfile('netEase');
    expect(account.snapshot()).toMatchObject({
      loginProfile: undefined,
      playlists: undefined,
      likes: undefined,
    });
  } finally {
    release();
  }
});

test('停用等待已接受的写入，写入失败仍交给调用方并允许后续重启', async () => {
  const previous = await openStorage();
  const pending = deferred<void>();
  const entered = deferred<void>();
  previous.write.mockImplementationOnce(async () => {
    entered.resolve();
    await pending.promise;
  });
  const write = previous.instance.save({key: keys.settings, data: {value: 1}});
  await entered.promise;
  let stopped = false;
  const closing = previous.stop().then(() => {
    stopped = true;
  });
  await Promise.resolve();
  expect(stopped).toBe(false);
  pending.resolve();
  await Promise.all([write, closing]);
  expect(stopped).toBe(true);

  const current = await openStorage();
  current.write.mockRejectedValueOnce(new Error('磁盘写入失败'));
  await expect(current.instance.save({key: keys.settings, data: {value: 2}})).rejects.toThrow(
    '磁盘写入失败',
  );
  await current.instance.save({key: keys.settings, data: {value: 3}});
  expect(await current.instance.load({key: keys.settings})).toEqual({value: 3});
});

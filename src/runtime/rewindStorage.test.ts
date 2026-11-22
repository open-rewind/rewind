// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {afterEach, expect, jest, test} from '@jest/globals';
import {Context} from '@openrewind/core';
import keys from '../../plugins/shared/rewind-ui/storage/keys';
import {apply as registerMusicServices} from '../../plugins/music-services';
import {bindContext} from '../../plugins/shared/rewind-ui/runtime';

// Jest 的 ESM 加载器保留 CJS default 层，仍使用库本身的存储实现。
const ActualStorage = jest.requireActual<{default: typeof import('react-native-storage').default}>(
  'react-native-storage',
).default;
jest.unstable_mockModule('react-native-storage', () => ({default: ActualStorage}));
const storageModule = await import('../../plugins/shared/rewind-ui/storage');
const {openCatalogAccount} = await import('../../plugins/shared/catalog-ui/accounts');
const {default: users} = await import('../../plugins/shared/catalog-ui/storage/users');

const contexts: Context[] = [];
const stops: (() => Promise<void>)[] = [];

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

test('迁移按音源写入账号数据，停用结清已开始的写入并拒绝队列中的旧写入', async () => {
  const legacy = await openStorage();
  await legacy.instance.save({
    key: keys.userInfo,
    data: {netEase: {userId: 1, nickname: '网易资料'}, qqMusic: {userId: 2, nickname: 'QQ 资料'}},
  });
  await legacy.instance.save({key: keys.likelist, data: {netEase: [10], qqMusic: ['mid']}});
  const source = await openStorage();
  source.ctx.provide('rewindUi', {storage: legacy.instance});
  async function activate() {
    let account!: Awaited<ReturnType<typeof openCatalogAccount>>;
    const fiber = source.ctx.extend({pluginId: 'org.openrewind.netease'}).use({
      inject: ['storage', 'rewindUi'],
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
    profile: {userId: 1, nickname: '网易资料'},
    likes: [10],
  });
  const pending = deferred<void>();
  const entered = deferred<void>();
  source.write.mockImplementationOnce(async (key, value) => {
    entered.resolve();
    await pending.promise;
    source.values.set(key, value);
  });
  const first = account.update((current) => ({...current, profile: undefined}));
  await entered.promise;
  const queued = expect(account.update((current) => ({...current, likes: [99]}))).rejects.toThrow(
    '音源账号存储已停止',
  );
  const closing = fiber.dispose();
  pending.resolve();
  await Promise.all([first, queued, closing]);
  const restarted = await activate();
  expect(restarted.account.snapshot().profile).toBeUndefined();
  expect(restarted.account.snapshot().likes).toEqual([10]);
  expect(await legacy.instance.load({key: keys.userInfo})).toMatchObject({
    qqMusic: {userId: 2, nickname: 'QQ 资料'},
  });
});

test('切换歌单用户原子更新列表，退出授权仍保留选中的公开用户', async () => {
  const {ctx, instance, values, write} = await openStorage();
  ctx.provide('rewindUi', {storage: instance});
  registerMusicServices(ctx);
  const release = bindContext(ctx);
  try {
    const account = await openCatalogAccount(ctx, {key: 'netEase', page: 'login'});
    ctx.catalogAccounts.register(account);
    const own = {userId: 1, nickname: '本人'};
    const guest = {userId: 2, nickname: '其他用户'};
    await users.saveLoginProfile(own, 'netEase', true);
    await users.saveUserPlayList([{id: 10}], 'netEase');
    await users.saveUserLikeList([11], 'netEase');

    write.mockRejectedValueOnce(new Error('磁盘写入失败'));
    await expect(users.selectPlaylistUser(guest, 'netEase', [{id: 20}])).rejects.toThrow(
      '磁盘写入失败',
    );
    expect(account.snapshot()).toMatchObject({profile: own, playlists: [{id: 10}]});

    await users.selectPlaylistUser(guest, 'netEase', [{id: 20}]);
    expect(values.get('catalog-account')).toMatchObject({
      loginProfile: own,
      profile: guest,
      playlists: [{id: 20}],
      likes: [11],
      otherUsers: [own],
    });
    await users.clearLoginProfile(own, 'netEase');
    expect(account.snapshot()).toMatchObject({
      profile: guest,
      loginProfile: undefined,
      playlists: undefined,
      likes: undefined,
      otherUsers: [],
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

// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {afterEach, expect, jest, test} from '@jest/globals';
import {Context} from '@openrewind/core';
import keys from '../../plugins/rewind/src/storage/keys';

// Jest 的 ESM 加载器保留 CJS default 层，仍使用库本身的存储实现。
const ActualStorage = jest.requireActual<{default: typeof import('react-native-storage').default}>(
  'react-native-storage',
).default;
jest.unstable_mockModule('react-native-storage', () => ({default: ActualStorage}));
const storageModule = await import('../../plugins/rewind/src/storage');
const {default: users} = await import('../../plugins/rewind/src/storage/users');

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
  return {instance: storageModule.storage, stop, read, write, values};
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

test('账号写队列捕获调用时实例，读取中和排队中的旧写入都不能跨重启保存', async () => {
  const previous = await openStorage();
  const read = deferred<unknown>();
  const entered = deferred<void>();
  previous.read.mockImplementationOnce(() => {
    entered.resolve();
    return read.promise;
  });
  const first = expect(
    users.saveUserStorage({userId: 1, nickname: '旧账号'}, 'netEase'),
  ).rejects.toThrow('界面存储已停止');
  const queued = expect(
    users.saveUserStorage({uin: 2, nick: '排队账号'}, 'qqMusic'),
  ).rejects.toThrow('界面存储已停止');
  await entered.promise;
  await previous.stop();
  const current = await openStorage();
  await users.saveUserStorage({userId: 3, nickname: '当前账号'}, 'netEase');
  read.resolve(JSON.stringify({rawData: {}}));
  await Promise.all([first, queued]);
  expect(current.write.mock.calls.filter(([key]) => key === keys.userInfo)).toHaveLength(1);
  expect(previous.write.mock.calls.filter(([key]) => key === keys.userInfo)).toEqual([]);
  expect(await users.getUserInfo()).toEqual({netEase: {userId: 3, nickname: '当前账号'}});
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

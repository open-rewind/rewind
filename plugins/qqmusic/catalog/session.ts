// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import type {QQSession} from '@openrewind/music';
import {cookies, clearPlatformCookies} from '../../../src/host/shared/platformNative';
import type {RequestScope} from '../../../src/host/shared/requests';

const origins = ['https://y.qq.com', 'https://u.y.qq.com'];
export function parseSession(header: string): QQSession {
  const values = new Map(
    header.split(';').flatMap((entry) => {
      const separator = entry.indexOf('=');
      return separator > 0
        ? [[entry.slice(0, separator).trim(), entry.slice(separator + 1).trim()]]
        : [];
    }),
  );
  const musicKey = values.get('qm_keyst') || values.get('qqmusic_key') || '';
  const musicId = (values.get('qqmusic_uin') || values.get('uin') || '0').replace(/^o0*/, '');
  let token = 5381;
  for (const char of musicKey) token = (token * 33 + char.charCodeAt(0)) & 0x7fffffff;
  const authenticated = musicKey.length > 0 && /^\d+$/.test(musicId) && Number(musicId) > 0;
  return {
    cookies: header,
    musicId: authenticated ? musicId : '0',
    musicKey: authenticated ? musicKey : '',
    token: authenticated ? token : 5381,
    loginType: authenticated ? (musicKey.startsWith('W_X') ? 1 : 2) : 0,
  };
}
export interface QQSessionStore {
  getGuid(): Promise<string>;
  getSession(): Promise<QQSession>;
  getWebSession(): Promise<QQSession>;
  parseSession(header: string): QQSession;
  acceptWebSession(header?: string): Promise<QQSession>;
  logout(): Promise<void>;
  withScope(scope: RequestScope): QQSessionStore;
}

export function createQQSession(ctx: Context, scope: RequestScope): QQSessionStore {
  let guid: Promise<string> | undefined;
  function sharedGuid() {
    scope.check();
    guid ??= ctx.storage.get<string | null>('guid', null).then(async (stored) => {
      if (stored) return stored;
      const value = String(Math.floor(Math.random() * 9_000_000_000) + 1_000_000_000);
      scope.check();
      await ctx.storage.set('guid', value);
      return value;
    });
    return guid;
  }
  function bind(consumer: RequestScope): QQSessionStore {
    const getGuid = () => consumer.run(() => sharedGuid());
    async function getWebSession() {
      return consumer.run(async () => {
        const [web, api] = await Promise.all(origins.map((origin) => cookies.get(origin)));
        return parseSession(
          Object.values({...web, ...api})
            .map((cookie) => cookie.name + '=' + cookie.value)
            .join('; '),
        );
      });
    }
    async function getSession() {
      return consumer.run(async (signal) => {
        const current = await getWebSession();
        signal.throwIfAborted();
        if (current.musicKey) return current;
        const stored = await ctx.storage.get<string>('session', '');
        signal.throwIfAborted();
        return parseSession(stored);
      });
    }
    async function acceptWebSession(header?: string) {
      consumer.check();
      const session = header === undefined ? await getWebSession() : parseSession(header);
      consumer.check();
      if (!session.musicKey) throw new Error('QQ 音乐尚未建立音乐授权会话');
      consumer.cancel();
      await consumer.run(async (signal) => {
        signal.throwIfAborted();
        await ctx.storage.set('session', session.cookies);
      });
      return session;
    }
    async function logout() {
      consumer.check();
      consumer.cancel();
      await consumer.run(async (signal) => {
        await ctx.storage.set('session', '');
        signal.throwIfAborted();
        await clearPlatformCookies(origins);
      });
    }
    return {
      getGuid,
      getSession,
      getWebSession,
      parseSession,
      acceptWebSession,
      logout,
      withScope: bind,
    };
  }
  return bind(scope);
}

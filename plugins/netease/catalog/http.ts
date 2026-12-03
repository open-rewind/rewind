// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import axios from 'axios';
import type * as z from 'zod/mini';
import {CatalogSchemas} from '@openrewind/music/catalog';
import {
  cookies,
  platformCrypto,
  clearPlatformCookies,
} from '../../../src/host/shared/platformNative';
import type {RequestScope} from '../../../src/host/shared/requests';

const origin = 'https://music.163.com';
const appOrigin = 'https://interface3.music.163.com';

export function createNeteaseHttp(scope: RequestScope, external?: AbortSignal) {
  const client = axios.create({
    baseURL: origin,
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Referer: origin,
      Origin: origin,
      'User-Agent':
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_6) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/13.1.2 Safari/605.1.15',
    },
    timeout: 15000,
    withCredentials: true,
  });
  async function getSessionCookies() {
    const [web, app] = await Promise.all([cookies.get(origin), cookies.get(appOrigin)]);
    return {...web, ...app};
  }
  async function getCsrfToken() {
    return scope.run(async (signal) => {
      const stored = await getSessionCookies();
      signal.throwIfAborted();
      return stored.__csrf?.value;
    }, external);
  }
  function request<S extends z.ZodMiniType>(schema: S, path: string, query = '') {
    return scope.run(async (signal) => {
      const stored = await getSessionCookies();
      signal.throwIfAborted();
      const response = await client.get<unknown>(
        query ? path + '?' + query.replace(/^\?/, '') : path,
        {
          signal,
          headers: {
            Cookie: Object.values(stored)
              .map((cookie) => cookie.name + '=' + cookie.value)
              .join('; '),
          },
        },
      );
      return CatalogSchemas.parseResponse(schema, response.data);
    }, external);
  }
  function cryptoRequest<S extends z.ZodMiniType>(
    schema: S,
    path: string,
    data: Record<string, unknown>,
  ) {
    return scope.run(async (signal) => {
      const stored = await getSessionCookies();
      signal.throwIfAborted();
      const encrypted = await platformCrypto.weapi({
        ...data,
        csrf_token: stored.__csrf?.value || '',
      });
      signal.throwIfAborted();
      const body =
        'params=' +
        encodeURIComponent(encrypted.params) +
        '&encSecKey=' +
        encodeURIComponent(encrypted.encSecKey);
      const response = await client.post<unknown>(path, body, {
        signal,
        // QR 授权保存在接口域，系统 CookieJar 会覆盖下方合并后的账号 Cookie。
        withCredentials: false,
        headers: {
          Cookie: Object.values(stored)
            .map((cookie) => cookie.name + '=' + cookie.value)
            .join('; '),
        },
      });
      if (response.data === '') throw new Error('网易云服务返回空响应');
      return CatalogSchemas.parseResponse(schema, response.data);
    }, external);
  }
  function eapiRequest<S extends z.ZodMiniType>(
    schema: S,
    path: string,
    data: Record<string, unknown>,
  ) {
    return scope.run(async (signal) => {
      const stored = await getSessionCookies();
      signal.throwIfAborted();
      const session = Object.fromEntries(
        Object.values(stored).map((cookie) => [cookie.name, cookie.value]),
      );
      const header = {...session, os: 'android', appver: '9.5.61', requestId: String(Date.now())};
      const params = await platformCrypto.eapi(path, {
        ...data,
        e_r: false,
        header: JSON.stringify(header),
      });
      signal.throwIfAborted();
      const result = await client.post<unknown>(
        appOrigin + path.replace(/^\/api\//, '/eapi/'),
        'params=' + encodeURIComponent(params),
        {
          signal,
          headers: {
            Cookie: Object.entries(header)
              .map(([name, value]) => name + '=' + value)
              .join('; '),
            'User-Agent': 'NeteaseMusic/9.5.61',
          },
        },
      );
      return CatalogSchemas.parseResponse(schema, result.data);
    }, external);
  }
  return {
    request,
    cryptoRequest,
    eapiRequest,
    getCsrfToken,
    async clearSession() {
      scope.check();
      scope.cancel();
      await scope.run(() => clearPlatformCookies([origin, appOrigin]));
    },
  };
}
export type NeteaseHttp = ReturnType<typeof createNeteaseHttp>;

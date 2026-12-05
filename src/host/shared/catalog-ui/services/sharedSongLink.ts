// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {OnlineProvider} from './providers';

export function sharedUrl(text: string): URL | undefined {
  const url = text.match(/https?:\/\/[^\s<>"')\]，。；、）】》]+/i)?.[0];
  if (!url) return;
  try {
    return new URL(url);
  } catch {
    return undefined;
  }
}

export async function sharedSongId(
  api: OnlineProvider,
  url: URL,
  signal: AbortSignal,
): Promise<string | undefined> {
  if (url.username || url.password || url.port) return;
  const direct = songId(api, url);
  if (direct) return direct;
  let short: string | undefined;
  if (api === 'netEase' && url.hostname === '163cn.tv' && /^\/[\w-]+$/.test(url.pathname)) {
    short = 'https://163cn.tv' + url.pathname;
  } else if (
    api === 'qqMusic' &&
    url.hostname === 'c6.y.qq.com' &&
    url.pathname === '/base/fcgi-bin/u'
  ) {
    const token = url.searchParams.get('__');
    if (token && /^[\w-]+$/.test(token)) short = 'https://c6.y.qq.com/base/fcgi-bin/u?__=' + token;
  }
  if (!short) return;
  const result = await fetch(short, {signal: signal as RequestInit['signal'], credentials: 'omit'});
  if (!result.ok) throw new Error('分享链接无法打开（HTTP ' + result.status + '）');
  signal.throwIfAborted();
  const id = songId(api, new URL(result.url));
  if (!id) throw new Error('分享链接未指向可识别的歌曲');
  return id;
}

function songId(api: OnlineProvider, url: URL): string | undefined {
  if (api === 'netEase' && ['music.163.com', 'y.music.163.com'].includes(url.hostname)) {
    const path = url.hash.startsWith('#/') ? new URL(url.hash.slice(1), url.origin) : url;
    const id = path.searchParams.get('id');
    if (['/song', '/m/song'].includes(path.pathname) && id && /^\d+$/.test(id)) return id;
  }
  if (api === 'qqMusic') {
    let id: string | null | undefined;
    if (url.hostname === 'y.qq.com')
      id = url.pathname
        .match(/^\/n\/(?:(?:ryqq|ryqq_v2)\/songDetail\/([\w]+)|yqq\/song\/([\w]+)\.html)\/?$/)
        ?.slice(1)
        .find(Boolean);
    else if (
      (url.hostname === 'i.y.qq.com' && url.pathname === '/v8/playsong.html') ||
      (url.hostname === 'i2.y.qq.com' && url.pathname === '/n3/other/pages/playsong/index.html')
    )
      id = url.searchParams.get('songmid');
    if (id && /^[A-Za-z0-9]+$/.test(id)) return id;
  }
}

// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {MusicSource} from '@openrewind/music';

function parseLink(url: URL) {
  if (url.hostname !== 'music.apple.com' || url.username || url.password || url.port) return;
  const path = url.pathname.match(/^\/([a-z]{2})\/(song|album)\/(?:([^/]+)\/)?([1-9]\d*)\/?$/i);
  if (!path) return;
  const [, region, type, slug, id] = path;
  if (type === 'song') return {region, trackId: id, slug};
  const trackId = url.searchParams.get('i');
  if (trackId && /^[1-9]\d*$/.test(trackId)) return {region, trackId};
}

export async function resolveAppleLink(
  url: URL,
  signal: AbortSignal,
  search: MusicSource['search'],
) {
  const link = parseLink(url);
  if (!link) return;
  signal.throwIfAborted();
  // 专辑链接中的名称属于专辑。用歌曲地址的跳转获取搜索词，避免把专辑 ID 当成曲目。
  let slug = link.slug;
  if (!slug) {
    const result = await fetch('https://music.apple.com/' + link.region + '/song/' + link.trackId, {
      method: 'HEAD',
      credentials: 'omit',
      signal: signal as RequestInit['signal'],
    });
    signal.throwIfAborted();
    if (!result.ok) throw new Error('Apple Music 分享链接无法打开（HTTP ' + result.status + '）');
    const song = parseLink(new URL(result.url));
    if (song?.trackId === link.trackId) slug = song.slug;
  }
  if (!slug) throw new Error('无法识别 Apple Music 歌曲链接');
  const query = decodeURIComponent(slug).replace(/-+/g, ' ').trim();
  const {tracks} = await search(query, {signal});
  const track = tracks.find(({ref}) => ref.trackId === link.trackId);
  if (!track) throw new Error('Apple Music 搜索结果中没有链接指定的版本');
  return track;
}

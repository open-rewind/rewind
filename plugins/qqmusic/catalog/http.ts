const endpoint = 'https://u.y.qq.com/cgi-bin/musicu.fcg';
import type * as z from 'zod/mini';
import {PlaybackSourceError} from '@openrewind/music';
import {QQMusicResponses, CatalogSchemas} from '@openrewind/music/catalog';
const {audioResponse, detailResponse, cdnResponse} = QQMusicResponses;
const {response} = CatalogSchemas;
import type {QQSessionStore} from './session';
import type {RequestScope} from '../../../src/host/shared/requests';
import type {CatalogTrackFields as TrackFields} from '@openrewind/music';
const envelope = response({});

function selectCdn(hosts: readonly string[] = []) {
  const addresses = hosts.filter((value) => /^https?:\/\/[^/]/.test(value));
  const named = addresses.filter((value) => /^[\w.-]*[a-z][\w.-]*$/i.test(new URL(value).hostname));
  return named.find((value) => value.startsWith('https:')) ?? named[0] ?? addresses[0];
}

export function createQQHttp(
  scope: RequestScope,
  sessions: QQSessionStore,
  external?: AbortSignal,
) {
  const {getSession} = sessions;
  async function request<S extends z.ZodMiniType>(
    url: string,
    options: RequestInit,
    stage: string,
    schema: S,
  ): Promise<z.output<S>> {
    return scope.run(async (signal) => {
      try {
        const response = await fetch(url, {
          ...options,
          credentials: 'include',
          // RN 与 WebView 引入的 DOM 声明对 onabort 可空性不同，共用标准 AbortSignal 实例。
          signal: signal as RequestInit['signal'],
        });
        if (!response.ok) throw new Error('HTTP ' + response.status);
        const value: unknown = await response.json();
        const data = CatalogSchemas.parseResponse(envelope, value);
        if (data.code !== 0)
          throw new Error(
            '业务码 ' +
              data.code +
              (data.message || data.msg ? '：' + (data.message || data.msg) : ''),
          );
        return CatalogSchemas.parseResponse(schema, value);
      } catch (error) {
        throw new Error(
          'QQ 音乐' +
            stage +
            '失败：' +
            (signal.aborted
              ? '请求已取消'
              : error instanceof Error
                ? error.message
                : String(error)),
          {cause: error},
        );
      }
    }, external);
  }

  async function call<S extends z.ZodMiniType>(
    module: string,
    method: string,
    param: Record<string, unknown>,
    stage: string,
    schema: S,
    currentSession?: Awaited<ReturnType<typeof getSession>>,
    variant?: Record<string, unknown>,
  ) {
    return scope.run(async (signal) => {
      const session = currentSession ?? (await getSession());
      signal.throwIfAborted();
      return request(
        endpoint,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Referer: 'https://y.qq.com/',
            Origin: 'https://y.qq.com',
            Cookie: session.cookies,
          },
          body: JSON.stringify({
            comm: {
              ct: 24,
              cv: 4747474,
              format: 'json',
              platform: 'yqq.json',
              uin: session.musicId,
              g_tk: session.token,
              g_tk_new_20200303: session.token,
              ...(session.musicKey
                ? {qq: session.musicId, authst: session.musicKey, tmeLoginType: session.loginType}
                : {}),
            },
            req_0: {module, method, param},
            ...(variant && {req_1: {module, method, param: {...param, ...variant}}}),
          }),
        },
        stage,
        schema,
      );
    }, external);
  }

  async function trackDetail(mid: string, session?: Awaited<ReturnType<typeof getSession>>) {
    const result = await call(
      'music.pf_song_detail_svr',
      'get_song_detail_yqq',
      {song_mid: mid},
      '歌曲详情',
      detailResponse,
      session,
    );
    if (result.req_0?.code !== 0)
      throw new Error('QQ 音乐歌曲详情失败：业务码 ' + result.req_0?.code);
    const track = result.req_0.data?.track_info;
    if (!track || (track.mid ?? track.songmid) !== mid)
      throw new Error('QQ 音乐歌曲详情缺少对应的曲目');
    return track;
  }

  async function getMusicUrl(mid: string, highQuality = false, track?: TrackFields) {
    return scope.run(async (signal) => {
      const session = await getSession();
      const guid = await sessions.getGuid();
      signal.throwIfAborted();
      let media = track?.file?.media_mid;
      let songType = track?.type ?? 0;
      if (!media) {
        const detail = await trackDetail(mid, session);
        media = detail.file?.media_mid;
        songType = detail.type ?? songType;
        if (!media) throw new Error('QQ 音乐歌曲详情缺少媒体标识');
      }
      const response = await call(
        'music.vkey.GetVkey',
        'UrlGetVkey',
        {
          guid,
          songmid: [mid],
          songtype: [songType],
          filename: [(highQuality ? 'M800' : 'M500') + media + '.mp3'],
          uin: session.musicId,
          ctx: 0,
        },
        '音源',
        audioResponse,
        session,
      );
      if (response.req_0?.code !== 0)
        throw new Error('QQ 音乐音源失败：业务码 ' + response.req_0?.code);
      const data = response.req_0.data;
      const item = data?.midurlinfo?.[0];
      if (!item) throw new Error('QQ 音乐音源响应缺少授权结果');
      if (item.result !== 0 || !item.purl)
        throw new PlaybackSourceError(
          'authorization',
          'QQ 音乐未返回播放授权（' + item.result + '）',
        );
      if (/^https?:\/\//.test(item.purl)) return item.purl;
      let hosts = data?.sip?.length ? data.sip : response.req?.data?.sip;
      if (!hosts?.length) {
        const cdn = await call(
          'music.audioCdnDispatch.cdnDispatch',
          'GetCdnDispatch',
          {guid, uid: session.musicId, use_new_domain: 1, use_ipv6: 1},
          '音源 CDN',
          cdnResponse,
          session,
        );
        if (cdn.req_0?.code !== 0)
          throw new Error('QQ 音乐 CDN 调度失败：业务码 ' + cdn.req_0?.code);
        hosts = cdn.req_0.data?.sip;
      }
      const host = selectCdn(hosts);
      if (!host) throw new Error('QQ 音乐音源响应缺少 CDN 地址');
      return new URL(item.purl, host).href;
    }, external);
  }

  return {call, request, trackDetail, getMusicUrl};
}
export type QQHttp = ReturnType<typeof createQQHttp>;

// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {
  FavoriteRequest,
  QQMusicCatalog,
  SourceFavorites,
  SourcePlaylists,
  Track,
} from '@openrewind/music';

type QQTrack = Awaited<ReturnType<QQMusicCatalog['searchSong']>>[number];
export function qqTrack(sourceId: string, item: QQTrack): Track {
  const mid = item.mid ?? item.songmid;
  const title = item.name ?? item.songname;
  if (!mid || !title) throw new Error('QQ 音乐曲目缺少标识或标题');
  const albumMid = item.album?.mid || item.albummid;
  return {
    ref: {sourceId, trackId: mid},
    title,
    artists: (item.singer ?? []).map(({name}) => name),
    album: item.album?.name || item.albumname,
    durationMs: item.interval === undefined ? undefined : item.interval * 1000,
    artwork: albumMid
      ? 'https://y.gtimg.cn/music/photo_new/T002R300x300M000' + albumMid + '.jpg'
      : undefined,
    catalogTrack: {...item, api: 'qqMusic'},
  };
}

export function qqPlaylists(
  sourceId: string,
  catalog: (signal: AbortSignal) => QQMusicCatalog,
): SourcePlaylists {
  return {
    async list({signal}) {
      const api = catalog(signal);
      const session = await api.getSession();
      if (!session.musicKey) return [];
      const [owned, saved] = await Promise.all([
        api.ownedPlaylists(),
        api.user_created_list(session.musicId),
      ]);
      if (!saved) throw new Error('QQ 音乐响应缺少收藏歌单');
      const ids = new Set(owned.map(({id}) => id));
      return [
        ...owned.map((item) => ({...item, writable: true})),
        ...saved.flatMap((item) => {
          const id = item.dissid ?? item.id;
          const title = item.dissname || item.title;
          if (id == null || !title || ids.has(String(id))) return [];
          ids.add(String(id));
          return [
            {id: String(id), title, artwork: item.logo || item.picurl, trackCount: item.songnum},
          ];
        }),
      ];
    },
    async tracks(id, {signal}) {
      const api = catalog(signal);
      const {musicId} = await api.getSession();
      const items = (await api.disslist({id, qq: musicId}))?.[0]?.songlist;
      if (!items) throw new Error('QQ 音乐响应缺少歌单歌曲');
      return items.map((item) => qqTrack(sourceId, item));
    },
    async create(title, {signal}) {
      const item = await catalog(signal).createPlaylist(title);
      return {...item, writable: true};
    },
    async add(id, tracks, {signal}) {
      if (tracks.some(({trackId}) => !/^[A-Za-z0-9_-]+$/.test(trackId)))
        throw new Error('QQ 音乐曲目标识无效');
      const api = catalog(signal);
      const session = await api.getSession();
      if (!session.musicKey) throw new Error('请先登录 QQ 音乐');
      const playlist = (await api.ownedPlaylists()).find((item) => item.id === id);
      if (!playlist) throw new Error('当前账号无权编辑此歌单');
      let completed = 0;
      try {
        for (const {trackId} of tracks) {
          const current = await api.getSession();
          if (current.musicId !== session.musicId || current.musicKey !== session.musicKey)
            throw new Error('QQ 音乐账号已变更');
          const result = await api.addToDir({
            dirid: playlist.dirId,
            songmid: trackId,
            qq: session.musicId,
            cookies: session.cookies,
          });
          if (result?.code !== 0 || (result.subcode != null && result.subcode !== 0))
            throw new Error(
              result?.message ||
                result?.msg ||
                'QQ 音乐加歌失败（' + (result?.code || result?.subcode) + '）',
            );
          completed++;
        }
      } catch (error) {
        if (completed)
          throw new Error('已加入 ' + completed + '/' + tracks.length + ' 首：' + String(error), {
            cause: error,
          });
        throw error;
      }
    },
  };
}

export function qqFavorites(
  sourceId: string,
  catalog: (signal: AbortSignal) => QQMusicCatalog,
): SourceFavorites {
  async function account(options: FavoriteRequest) {
    const api = catalog(options.signal);
    const session = await api.getSession();
    if (!session.musicKey || session.musicId !== options.accountId)
      throw new Error('请重新登录 QQ 音乐');
    return {api, session};
  }
  return {
    async has(track, options) {
      return (await account(options)).api.favoriteStatus(track.ref.trackId);
    },
    async list(options) {
      const {api} = await account(options);
      const {songs, next} = await api.favoriteSongs(options.offset);
      return {tracks: songs.map((item) => qqTrack(sourceId, item)), next};
    },
    async set(track, liked, options) {
      const {api, session} = await account(options);
      const mid = track.ref.trackId;
      if (!/^[A-Za-z0-9_-]+$/.test(mid)) throw new Error('QQ 音乐曲目标识无效');
      const songId = track.catalogTrack?.songid ?? track.catalogTrack?.id;
      if (!liked && !/^\d+$/.test(String(songId))) throw new Error('缺少 QQ 音乐歌曲数字标识');
      const result = liked
        ? await api.like({songmid: mid, qq: session.musicId, cookies: session.cookies})
        : await api.dislike({
            id: songId!,
            dirid: 201,
            qq: session.musicId,
            cookies: session.cookies,
          });
      if (!result || result.code !== 0 || (result.subcode != null && result.subcode !== 0))
        throw new Error(
          result?.message ||
            result?.msg ||
            'QQ 音乐喜爱写入失败（' + (result?.code || result?.subcode) + '）',
        );
      if ((await api.favoriteStatus(mid)) !== liked) throw new Error('QQ 音乐尚未确认喜爱变更');
    },
  };
}

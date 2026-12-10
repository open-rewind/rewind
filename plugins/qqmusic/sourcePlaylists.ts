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
  async function subscription(api: QQMusicCatalog, user: string, id: string) {
    const [owned, saved] = await Promise.all([api.ownedPlaylists(), api.user_created_list(user)]);
    if (!saved) throw new Error('QQ 音乐响应缺少收藏歌单');
    if (owned.some((item) => item.id === id)) return null;
    return saved.some((item) => String(item.dissid ?? item.id) === id);
  }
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
        ...owned.map((item) => ({...item, writable: item.dirId < 201 || item.dirId > 206})),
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
      const {songs} = await catalog(signal).playlistDetail(id);
      return songs.map((item) => qqTrack(sourceId, item));
    },
    favorite: {
      async has(id, signal) {
        const api = catalog(signal);
        const session = await api.getSession();
        return session.musicKey ? subscription(api, session.musicId, id) : null;
      },
      async set(id, liked, signal) {
        if (!/^\d+$/.test(id)) throw new Error('QQ 音乐歌单标识无效');
        const api = catalog(signal);
        const session = await api.getSession();
        if (!session.musicKey) throw new Error('请先登录 QQ 音乐');
        const current = await subscription(api, session.musicId, id);
        if (current == null) throw new Error('自己的歌单已在资料库');
        if (current === liked) return;
        const response = await api.subscribe_playlist({
          id,
          op: liked ? 'subscribe' : 'unsubscribe',
        });
        if (!response || response.code !== 0) throw new Error('QQ 音乐歌单收藏失败');
        if (
          (await api.getSession()).musicId !== session.musicId ||
          (await subscription(api, session.musicId, id)) !== liked
        )
          throw new Error('QQ 音乐尚未确认收藏变更');
      },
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
      if (!playlist || (playlist.dirId >= 201 && playlist.dirId <= 206))
        throw new Error('当前账号无权编辑此歌单');
      let completed = 0;
      try {
        for (const {trackId} of tracks) {
          await api.addPlaylistSong({
            playlistId: playlist.id,
            dirId: playlist.dirId,
            mid: trackId,
            accountId: session.musicId,
          });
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
    async set(track, liked, options) {
      const {api} = await account(options);
      await api.setFavorite(track.ref.trackId, liked, options.accountId);
    },
    async list(options) {
      const {api} = await account(options);
      const {songs, next} = await api.favoriteSongs(options.offset);
      return {tracks: songs.map((item) => qqTrack(sourceId, item)), next};
    },
  };
}

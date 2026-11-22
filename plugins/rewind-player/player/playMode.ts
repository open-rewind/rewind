import {toast} from '../../shared/rewind-ui/native/toast';
import providers from '../../shared/catalog-ui/services/providers';
import locales from '../../shared/rewind-ui/locales';
import * as services from '../../shared/catalog-ui/services';
import users from '../../shared/catalog-ui/storage/users';
import type {TrackFields} from '../../shared/catalog-ui/services/track';
import type {Provider} from '../../shared/catalog-ui/services/providers';

async function refreshNeteaseLikes() {
  const response = await services.Netease.likelist();
  if (response?.code === 200 && response.ids)
    await users.saveUserLikeList(response.ids, providers.netEase);
}

async function refreshQQLikes(qq: string) {
  const profile = await services.QQMusic.profile(qq);
  const playlist = profile?.mymusic.find(
    (item) => item.title === '喜欢' || item.title === '我喜欢',
  );
  const id = playlist?.id || playlist?.dissid;
  if (!id) return;
  const response = await services.QQMusic.disslist({id, qq});
  if (response?.[0]?.songlist)
    await users.saveUserLikeList(
      response[0].songlist.map((song) => song.songmid!),
      providers.qqMusic,
    );
}

async function likeNetease(song: TrackFields, isLike: boolean) {
  const response = await services.Netease.like({id: song.id!, isLike});
  if (response?.code === 200) await refreshNeteaseLikes();
  else if (response?.code === 512) toast(locales.PAIDSONG_CANT_COLLECT);
  else if (response?.code === -460) {
    const status = await services.Netease.login_status();
    const owner = status.code === 200 ? status.profile?.userId : undefined;
    if (owner == null) throw new Error('请先登录网易云音乐');
    const playlists = await services.Netease.user_playlist(owner);
    if (playlists.code !== 200) throw new Error(playlists.message || locales.PLAYLIST_FETCH_FAILED);
    const id = playlists.playlist?.[0]?.id;
    if (id)
      await services.Netease.playlist_tracks({
        op: isLike ? 'add' : 'del',
        pid: id,
        tracks: song.id!,
      });
  }
}

async function likeQQ(song: TrackFields, isLike: boolean) {
  const account = await services.QQMusic.getSession();
  if (!account.musicKey) throw new Error('请先登录 QQ 音乐');
  if (isLike) {
    await services.QQMusic.like({
      songmid: (song.mid || song.songmid)!,
      qq: account.musicId,
      cookies: account.cookies,
    });
    await refreshQQLikes(account.musicId);
  } else {
    const response = await services.QQMusic.dislike({
      id: (song.id || song.songid)!,
      qq: account.musicId,
      cookies: account.cookies,
    });
    if (response?.code !== 0) toast(locales.ERROR);
  }
}

export default {
  async onLike(song: TrackFields, api: Provider, liked = true) {
    if (api === providers.netEase) {
      await likeNetease(song, !liked);
      await users.removeNetEasePlaylistCache();
    } else if (api === providers.qqMusic) await likeQQ(song, !liked);
  },
};

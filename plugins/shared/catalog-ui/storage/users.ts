import {storage} from '../../rewind-ui/storage/index';
import {getContext} from '../../rewind-ui/runtime';
import keys from '../../rewind-ui/storage/keys';
import {playlistUsers, readLegacy, samePlaylistUser} from '../accounts';
import type {Provider} from '../services/providers';
import type {TrackFields, TrackId} from '../services/track';
import type {NeteaseAccount, Playlist, ProviderPlaylists} from '../../rewind-ui/storage/models';
import type {defaultSettings} from '../../rewind-ui/settings/defaults';
import type {CatalogAccountState} from '../accounts';

function accounts() {
  return getContext().get('catalogAccounts')?.list() ?? [];
}

function account(api: Provider) {
  return accounts().find(({key}) => key === api);
}

function update(
  api: Provider,
  change: (current: Readonly<CatalogAccountState>) => CatalogAccountState,
) {
  const store = account(api);
  if (!store) throw new Error('音源账号存储不可用：' + api);
  return store.update(change);
}

function displayProfile({userId, avatarUrl, nickname, signature}: NeteaseAccount): NeteaseAccount {
  return {userId, avatarUrl, nickname, signature};
}

export default {
  snapshot(api: Provider): Readonly<CatalogAccountState> {
    return account(api)?.snapshot() ?? {};
  },
  async getUserPlayList(): Promise<ProviderPlaylists | null> {
    const lists = accounts().flatMap((item) => {
      const {playlists} = item.snapshot();
      return playlists ? [[item.key, playlists]] : [];
    });
    return lists.length ? Object.fromEntries(lists) : null;
  },
  async getUserLikes(api: Provider) {
    return account(api)?.snapshot().likes ?? [];
  },
  selectPlaylistUser(profile: NeteaseAccount, api: Provider, playlists: Playlist[]) {
    return update(api, (current) => ({
      ...current,
      profile: displayProfile(profile),
      playlists,
      otherUsers: playlistUsers(current).filter((item) => !samePlaylistUser(item, profile)),
    }));
  },
  rememberPlaylistUser(profile: NeteaseAccount, api: Provider) {
    return update(api, (current) => ({
      ...current,
      otherUsers: samePlaylistUser(profile, current.profile)
        ? current.otherUsers
        : [
            displayProfile(profile),
            ...(current.otherUsers ?? []).filter((item) => !samePlaylistUser(item, profile)),
          ],
    }));
  },
  removePlaylistUser(profile: NeteaseAccount, api: Provider) {
    return update(api, (current) => {
      const selected = samePlaylistUser(current.profile, profile);
      return {
        ...current,
        profile: selected ? undefined : current.profile,
        playlists: selected ? undefined : current.playlists,
        otherUsers: current.otherUsers?.filter((item) => !samePlaylistUser(item, profile)),
      };
    });
  },
  saveLoginProfile(profile: NeteaseAccount, api: Provider, select = false) {
    return update(api, (current) => {
      const sameLogin = samePlaylistUser(current.loginProfile ?? current.profile, profile);
      const changedLogin = current.loginProfile != null && !sameLogin;
      const sameSelection = samePlaylistUser(current.profile, profile);
      const display = displayProfile(profile);
      return {
        ...current,
        loginProfile: display,
        profile: select || sameSelection ? display : current.profile,
        playlists: (select && !sameSelection) || changedLogin ? undefined : current.playlists,
        likes: sameLogin ? current.likes : undefined,
        playlistCache: sameLogin ? current.playlistCache : undefined,
        otherUsers: select
          ? playlistUsers(current).filter((item) => !samePlaylistUser(item, profile))
          : current.otherUsers,
      };
    });
  },
  clearLoginProfile(profile: NeteaseAccount, api: Provider) {
    return update(api, (current) => ({
      ...current,
      loginProfile: undefined,
      profile: samePlaylistUser(current.profile, profile) ? undefined : current.profile,
      playlists: undefined,
      likes: undefined,
      playlistCache: undefined,
      otherUsers: current.otherUsers?.filter((item) => !samePlaylistUser(item, profile)),
    }));
  },
  saveUserPlayList: (playlists: Playlist[], api: Provider) =>
    update(api, (current) => ({...current, playlists})),
  saveUserLikeList: (likes: TrackId[], api: Provider) =>
    update(api, (current) => ({...current, likes})),
  async getNeteasePlaylistCache() {
    return account('netEase')?.snapshot().playlistCache ?? [];
  },
  saveNeteasePlayListCache(id: TrackId, name: string, tracks: TrackFields[]) {
    return update('netEase', (current) => {
      const playlistCache = (current.playlistCache ?? []).filter((item) => item.id !== id);
      if (playlistCache.length > 64) playlistCache.splice(0, 32);
      playlistCache.push({tracks, name, id});
      return {...current, playlistCache};
    });
  },
  removeNetEasePlaylistCache(id?: TrackId) {
    return update('netEase', (current) => {
      const target = id ?? current.playlists?.[0]?.id;
      return {
        ...current,
        playlistCache: current.playlistCache?.filter((item) => item.id !== target),
      };
    });
  },
  getSettings: () => readLegacy<typeof defaultSettings>(storage, keys.settings),
  async getCharts() {
    return account('netEase')?.snapshot().charts;
  },
  saveCharts: (charts: Playlist[]) => update('netEase', (current) => ({...current, charts})),
};

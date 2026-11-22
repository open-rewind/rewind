import {storage} from '../../rewind-ui/storage/index';
import {getContext} from '../../rewind-ui/runtime';
import keys from '../../rewind-ui/storage/keys';
import {readLegacy} from '../accounts';
import type {Provider} from '../services/providers';
import type {TrackFields, TrackId} from '../services/track';
import type {
  Accounts,
  NeteaseAccount,
  QQProfile,
  Playlist,
  ProviderPlaylists,
} from '../../rewind-ui/storage/models';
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

export default {
  async getUserInfo(): Promise<Accounts | null> {
    const profiles = accounts().flatMap((item) => {
      const {profile} = item.snapshot();
      return profile ? [[item.key, profile]] : [];
    });
    return profiles.length ? Object.fromEntries(profiles) : null;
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
  async saveUserStorage(info: NeteaseAccount & QQProfile, api: Provider) {
    const store = account(api);
    if (!store) throw new Error('音源账号存储不可用：' + api);
    return store.update((current) => ({...current, profile: store.normalize(info)}));
  },
  clearUser: (api: Provider) =>
    update(api, (current) => ({
      ...current,
      profile: undefined,
      playlists: undefined,
      likes: undefined,
      playlistCache: undefined,
    })),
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
  async getRestUsers() {
    return account('netEase')?.snapshot().otherUsers;
  },
  saveRestUsers: (otherUsers: NeteaseAccount[]) =>
    update('netEase', (current) => ({...current, otherUsers})),
};

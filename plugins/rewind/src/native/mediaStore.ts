import {NativeModules, PermissionsAndroid, Platform} from 'react-native';
import {extractBasicInfo} from '../services/trackInfo';
import type {TrackFields, TrackId} from '../services/track';
import {getContext} from '../runtime';

async function getPlayList(): Promise<{numbers: number; data: MediaTrack[]}> {
  const ctx = getContext();
  const source = ctx.sources.get('org.openrewind.local');
  if (!source) throw new Error('本地音乐插件未启用');
  const controller = new AbortController();
  const stop = ctx.effect(() => () => controller.abort());
  try {
    const result = await source.search('', {signal: controller.signal});
    const data = result.tracks.map((track): MediaTrack => ({
      id: track.ref.trackId,
      title: track.title,
      singer: track.artists.join(' / '),
      album: track.album ?? '',
      albumId: String(track.catalogTrack?.albumId ?? ''),
      duration: track.durationMs ?? 0,
      path: track.catalogTrack?.path ?? 'content://media/external/audio/media/' + track.ref.trackId,
    }));
    return {numbers: data.length, data};
  } finally {
    await stop();
  }
}

export interface MediaTrack {
  id: string;
  title: string;
  singer: string;
  album: string;
  albumId: string;
  duration: number;
  path: string;
}

const native = NativeModules.RNMediaStore as {
  getPlayList(): Promise<{numbers: number; data: MediaTrack[]}>;
  getArtWork(id: string): Promise<string>;
  publish(path: string, name: string, mime: string, subdirectory: string): Promise<string>;
  deleteAudio(id: string): Promise<boolean>;
};

async function writePermission() {
  if (Number(Platform.Version) > 28) return;
  const permission = PermissionsAndroid.PERMISSIONS.WRITE_EXTERNAL_STORAGE;
  if (
    !(await PermissionsAndroid.check(permission)) &&
    (await PermissionsAndroid.request(permission)) !== PermissionsAndroid.RESULTS.GRANTED
  ) {
    throw new Error('需要媒体文件保存权限');
  }
}

export default {
  getPlayList,
  getArtWork: (id: TrackId) => native.getArtWork(String(id)),
  async publish(path: string, name: string, mime: string, subdirectory: string) {
    await writePermission();
    return native.publish(path, name, mime, subdirectory);
  },
  async deleteAudio(id: TrackId) {
    await writePermission();
    return native.deleteAudio(String(id));
  },
  async attachLocalPath<T extends TrackFields>(tracks: T[]) {
    const {data} = await getPlayList();
    const locals = data.filter((track) => track.duration / 1000 > 60);
    for (const track of tracks) {
      const info = extractBasicInfo(track);
      if (!Array.isArray(info.singer) || !info.singer.length) continue;
      for (const local of locals) {
        if (
          (info.song === local.title && info.singer[0].name === local.singer) ||
          info.singer[0].name + ' - ' + info.song === local.title
        )
          track.localPath = local.path;
      }
    }
    return tracks;
  },
};

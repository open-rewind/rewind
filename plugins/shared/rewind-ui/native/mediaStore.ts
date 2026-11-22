import {NativeModules, PermissionsAndroid, Platform} from 'react-native';
import type {TrackId} from '../../catalog-ui/services/track';
import {getConsumerSignal, getContext} from '../runtime';

const native = NativeModules.RNMediaStore as {
  publish(path: string, name: string, mime: string, subdirectory: string): Promise<string>;
};

function localMedia() {
  const library = getContext().get('localMedia');
  if (!library) throw new Error('本地音乐插件未启用');
  return library;
}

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
  getArtWork: (id: TrackId) => localMedia().artwork(String(id), {signal: getConsumerSignal()}),
  async publish(path: string, name: string, mime: string, subdirectory: string) {
    await writePermission();
    return native.publish(path, name, mime, subdirectory);
  },
  deleteAudio(id: TrackId) {
    return localMedia().remove(String(id), {signal: getConsumerSignal()});
  },
};

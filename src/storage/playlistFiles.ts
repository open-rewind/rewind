import BlobUtil from 'react-native-blob-util';
import {nativeStorage, playlist_dir} from './paths';
import type {PlaylistDocument} from './models';
import createEmitter from '../events/Emitter';

const official = 'org.openrewind.playlists';
let selected: string | undefined;
let writes = Promise.resolve();
const documentOwner = Symbol('playlistOwner');
const changes = createEmitter<{saved: PlaylistDocument}>();
export function selectPlaylistOwner(owner?: string) {
  selected = owner;
}
function directory(owner: string) {
  if (!/^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)+$/.test(owner)) throw new Error('无效的歌单插件标识');
  return owner === official ? playlist_dir : playlist_dir + '/plugins/' + owner;
}

async function write(owner: string, contents: string) {
  const dir = directory(owner);
  const file = dir + '/playlist.json';
  if (!(await BlobUtil.fs.isDir(dir))) await BlobUtil.fs.mkdir(dir);
  await BlobUtil.fs.writeFile(file + '.writing', contents, 'utf8');
  await nativeStorage.replaceFile(file + '.writing', file);
}

function parse(contents: string): PlaylistDocument {
  const data: unknown = JSON.parse(contents);
  if (!data || typeof data !== 'object' || !('playlists' in data) || !Array.isArray(data.playlists))
    throw new Error('本地歌单格式无效');
  return data as PlaylistDocument;
}

export async function readDocument(owner: string): Promise<PlaylistDocument | null> {
  const file = directory(owner) + '/playlist.json';
  return (await BlobUtil.fs.exists(file)) ? parse(await BlobUtil.fs.readFile(file, 'utf8')) : null;
}
export async function writeDocument(owner: string, data: PlaylistDocument) {
  const contents = JSON.stringify(data);
  parse(contents);
  writes = writes.then(
    () => write(owner, contents),
    () => write(owner, contents),
  );
  return writes;
}
export async function playlistOwners() {
  const dir = playlist_dir + '/plugins';
  return [official, ...((await BlobUtil.fs.isDir(dir)) ? await BlobUtil.fs.ls(dir) : [])];
}
export async function deleteDocument(owner: string) {
  const file = directory(owner) + '/playlist.json';
  for (const path of [file, file + '.writing'])
    if (await BlobUtil.fs.exists(path)) await BlobUtil.fs.unlink(path);
}
export default {
  onSaved(listener: (document: PlaylistDocument) => void) {
    return changes.addListener('saved', listener);
  },
  async validate() {
    await readDocument(official);
  },
  async getPlaylist(): Promise<PlaylistDocument> {
    if (!selected) throw new Error('请先启用歌单插件');
    const owner = selected;
    const document = (await readDocument(owner)) ?? {playlists: []};
    return Object.assign(document, {[documentOwner]: owner});
  },
  async toPlaylist(data: PlaylistDocument) {
    if (
      !selected ||
      (data as PlaylistDocument & {[documentOwner]?: string})[documentOwner] !== selected
    )
      throw new Error('歌单插件已改变，请重新打开歌单');
    const owner = selected;
    await writeDocument(owner, data);
    if (selected === owner) changes.emit('saved', data);
  },
};

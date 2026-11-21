// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {discoverGithub, findGithubUpdate} from './github';
import type {InstalledSource} from './sources';
const commit = '1'.repeat(40);
const blob = '2'.repeat(40);
const ok = (data: unknown) => ({status: 200, text: JSON.stringify(data)});
const installed: InstalledSource = {
  active: false,
  enabled: true,
  signer: '',
  commit,
  blob,
  origin: 'https://github.com/a/b/blob/main/source.ts',
  manifest: {
    id: 'test.music',
    name: '音乐',
    apiVersion: 1,
    version: '2.10.0',
    permissions: {mediaHosts: []},
  },
};
test('分支更新按文件内容判断，固定提交和本地源码跳过网络', async () => {
  const entry = {
    name: 'source.ts',
    origin: installed.origin,
    url: '',
    kind: 'ts' as const,
    blob,
    commit: '3'.repeat(40),
  };
  expect(await findGithubUpdate(installed, async () => [entry])).toBeUndefined();
  const changed = {...entry, blob: '4'.repeat(40)};
  expect(await findGithubUpdate(installed, async () => [changed])).toEqual(changed);
  const offline = async () => {
    throw new Error('离线');
  };
  for (const origin of ['content://source', installed.origin.replace('/main/', '/' + commit + '/')])
    expect(await findGithubUpdate({...installed, origin}, offline)).toBeUndefined();
  await expect(findGithubUpdate(installed, offline)).rejects.toThrow('离线');
});
test('同签名来源只提示更高的数字版本', async () => {
  const source = {...installed, origin: 'https://github.com/a/b', signer: 'test'};
  const entry = {
    name: '源',
    id: source.manifest.id,
    origin: source.origin,
    url: '',
    kind: 'orp' as const,
  };
  for (const version of ['2.9.99', '2.10.0', '02.010.0'])
    expect(await findGithubUpdate(source, async () => [{...entry, version}])).toBeUndefined();
  expect(await findGithubUpdate(source, async () => [{...entry, version: '2.11.0'}])).toMatchObject(
    {version: '2.11.0'},
  );
});
test('按提交读取文件元信息，保留斜杠分支及文件身份', async () => {
  const urls: string[] = [];
  const entries = await discoverGithub(
    'https://github.com/A/B/blob/feature/source/music.ts',
    async (url) => {
      urls.push(url);
      if (url.endsWith('/heads/feature')) return {status: 404, text: ''};
      if (url.endsWith('/heads/feature/source')) return ok({object: {type: 'commit', sha: commit}});
      return ok({type: 'file', sha: blob});
    },
  );
  expect(urls[2]).toBe('https://api.github.com/repos/a/b/contents/music.ts?ref=' + commit);
  expect(entries[0]).toMatchObject({
    fixed: false,
    commit,
    blob,
    url: 'https://api.github.com/repos/a/b/git/blobs/' + blob,
  });
  const pinned = await discoverGithub(
    'https://github.com/a/b/blob/' + commit + '/music.ts',
    async () => ok({type: 'file', sha: blob}),
  );
  expect(pinned[0].fixed).toBe(true);
});
test('仓库索引可选择多个插件，校验附件归属', async () => {
  const assets = ['openrewind-index.json', 'a.orp', 'b.orp'].map((name) => ({name}));
  const plugins = ['a', 'b'].map((id) => ({id, name: id, version: '1.0.0', asset: id + '.orp'}));
  const discover = () =>
    discoverGithub('https://github.com/A/B', async (url) =>
      url.endsWith('/latest') ? ok({tag_name: 'v1', assets}) : ok({format: 1, plugins}),
    );
  expect((await discover()).map((item) => item.id)).toEqual(['a', 'b']);
  assets.pop();
  await expect(discover()).rejects.toThrow('签名包不存在');
});

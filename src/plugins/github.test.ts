// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {discoverGithub} from './github';
const commit = '1'.repeat(40);
const blob = '2'.repeat(40);
const ok = (data: unknown) => ({status: 200, text: JSON.stringify(data)});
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

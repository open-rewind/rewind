// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import * as z from 'zod/mini';
import type {InstalledSource} from './sources';

type Read = (url: string, raw?: boolean) => Promise<{status: number; text: string}>;
export interface RemoteSource {
  origin: string;
  id?: string;
  version?: string;
  commit?: string;
  blob?: string;
  fixed?: boolean;
  name: string;
  url: string;
  kind: 'ts' | 'orp';
}
const checksum = z.string().check(z.regex(/^[0-9a-f]{40}$/));
const index = z.object({
  format: z.literal(1),
  plugins: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        version: z.string().check(z.regex(/^\d+\.\d+\.\d+$/)),
        asset: z.string().check(z.regex(/^[\w.-]+\.orp$/)),
      }),
    )
    .check(z.minLength(1), z.maxLength(128)),
});
const release = z.object({tag_name: z.string(), assets: z.array(z.object({name: z.string()}))});
const reference = z.object({object: z.object({sha: checksum, type: z.literal('commit')})});
const file = z.object({sha: checksum, type: z.literal('file')});

export async function findGithubUpdate(
  source: InstalledSource,
  discover: (origin: string) => Promise<RemoteSource[]>,
) {
  const {manifest, signer, commit, blob} = source;
  const origin =
    source.origin.startsWith('apk:') && signer ? manifest.updateRepository : source.origin;
  if (
    !origin?.startsWith('https://github.com/') ||
    (commit && origin.includes('/blob/' + commit + '/'))
  )
    return;
  const options = await discover(origin);
  if (!signer) {
    const entry = options[0];
    if (entry?.kind === 'ts' && !entry.fixed && entry.blob !== blob) return entry;
    return;
  }
  const entry = options.find((item) => item.id === manifest.id);
  if (!entry?.version) throw new Error('发行索引缺少已安装的音源');
  const current = manifest.version.split('.').map(BigInt);
  const next = entry.version.split('.').map(BigInt);
  const difference = next.findIndex((part, i) => part !== current[i]);
  if (difference >= 0 && next[difference] > current[difference]) return entry;
}

export async function readText(read: Read, url: string, raw = false) {
  const response = await read(url, raw);
  if (response.status !== 200) throw new Error(`GitHub 请求失败（${response.status}）`);
  return response.text;
}

export async function discoverGithub(input: string, read: Read): Promise<RemoteSource[]> {
  const match = /^https:\/\/github\.com\/([\w-]+)\/([\w.-]+)(?:\/blob\/(.+?))?\/?$/.exec(
    input.trim(),
  );
  if (!match || match[2] === '.' || match[2] === '..')
    throw new Error('请输入 GitHub 仓库首页或 .ts 文件页');
  const repo = (match[1] + '/' + match[2]).toLowerCase();
  const root = 'https://github.com/' + repo;
  const api = 'https://api.github.com/repos/' + repo;
  if (!match[3]) {
    const latest = release.parse(JSON.parse(await readText(read, api + '/releases/latest')));
    const assets = new Set(latest.assets.map((asset) => asset.name));
    if (!assets.has('openrewind-index.json')) throw new Error('此发行记录缺少插件索引');
    const base = root + '/releases/download/' + encodeURIComponent(latest.tag_name) + '/';
    const entries = index.parse(
      JSON.parse(await readText(read, base + 'openrewind-index.json')),
    ).plugins;
    if (new Set(entries.map((entry) => entry.id)).size !== entries.length)
      throw new Error('索引内插件标识重复');
    return entries.map((entry) => {
      if (!assets.has(entry.asset)) throw new Error('索引引用的签名包不存在');
      return {...entry, origin: root, kind: 'orp', url: base + encodeURIComponent(entry.asset)};
    });
  }
  const parts = match[3].split('/').map((part) => {
    const value = decodeURIComponent(part);
    if (
      !value ||
      /[\\/#?]/.test(value) ||
      Array.from(value).some((c) => c.charCodeAt(0) < 32) ||
      value === '.' ||
      value === '..'
    )
      throw new Error('文件路径无效');
    return encodeURIComponent(value);
  });
  if (parts.length < 2 || !parts[parts.length - 1].endsWith('.ts'))
    throw new Error('请选择 .ts 文件页');
  const fixed = /^[0-9a-f]{40}$/.test(parts[0]);
  let branch = parts[0];
  let commit = branch;
  let start = 1;
  if (!fixed) {
    for (;;) {
      const ref = await read(api + '/git/ref/heads/' + branch);
      if (ref.status === 200) {
        commit = reference.parse(JSON.parse(ref.text)).object.sha;
        break;
      }
      if (ref.status !== 404 || start >= parts.length - 1)
        throw new Error(`无法解析 GitHub 分支（${ref.status}）`);
      branch += '/' + parts[start++];
    }
  }
  const path = parts.slice(start).join('/');
  // 在固定提交上取得 blob 标识，再按标识下载原文，避免分支移动后装入另一版。
  const metadata = file.parse(
    JSON.parse(await readText(read, api + '/contents/' + path + '?ref=' + commit)),
  );
  return [
    {
      name: decodeURIComponent(parts[parts.length - 1]),
      origin: root + '/blob/' + branch + '/' + path,
      kind: 'ts',
      fixed,
      commit,
      blob: metadata.sha,
      url: api + '/git/blobs/' + metadata.sha,
    },
  ];
}

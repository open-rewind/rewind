// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync, createPublicKey, verify} from 'node:crypto';
import {Buffer} from 'node:buffer';
import {mkdtemp, readFile, writeFile, rm} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {tmpdir} from 'node:os';
import path from 'node:path';
import process from 'node:process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {buildPlugin} from './pack-plugin.mjs';

const declaration =
  "export const manifest = {id:'test.ui',name:'测试界面',version:'1.0.0',apiVersion:3} as const;";

async function fixture(t) {
  const directory = await mkdtemp(path.join(tmpdir(), 'rewind-plugin-v3-'));
  t.after(() => rm(directory, {recursive: true, force: true}));
  return directory;
}

test('独立 TSX 包共享运行库，打入本地依赖和图片并导出可执行插件', async (t) => {
  const directory = await fixture(t);
  const entry = path.join(directory, 'plugin.tsx');
  await writeFile(path.join(directory, 'title.ts'), "export const title = 'shared instance';");
  await writeFile(path.join(directory, 'cover.png'), Buffer.from('89504e470d0a1a0a', 'hex'));
  await writeFile(
    entry,
    `
    import React from 'react';
    import {View} from 'react-native';
    import {title} from './title';
    import cover from './cover.png';
    ${declaration}
    export const name = 'test-ui';
    export const inject = ['ui'];
    export function apply(ctx: any) {
      ctx.ui.register({React, cover, render: () => <View title={title} />});
    }
  `,
  );
  const {manifest, code} = await buildPlugin(entry);
  assert.equal(manifest.apiVersion, 3);
  const React = {identity: 'host-react'};
  const View = {identity: 'host-view'};
  const shared = {
    react: React,
    'react-native': {View},
    'react/jsx-runtime': {jsx: (type, props) => ({type, props})},
  };
  const module = {exports: {}};
  new Function('require', 'module', 'exports', code)(
    (name) => {
      assert.ok(Object.hasOwn(shared, name), '包包含未声明的运行时依赖：' + name);
      return shared[name];
    },
    module,
    module.exports,
  );
  let registration;
  module.exports.apply({
    ui: {
      register: (value) => {
        registration = value;
      },
    },
  });
  assert.equal(registration.React, React);
  assert.equal(registration.render().type, View);
  assert.equal(registration.render().props.title, 'shared instance');
  assert.match(registration.cover, /^data:image\/png;base64,/);
  assert.doesNotMatch(code, /require\(["']\.\/title/);
});

test('打包拒绝旧接口清单和未公开的 RN 内部模块', async (t) => {
  const directory = await fixture(t);
  const entry = path.join(directory, 'plugin.ts');
  await writeFile(entry, declaration.replace('apiVersion:3', 'apiVersion:2'));
  await assert.rejects(buildPlugin(entry), /apiVersion: 3/);
  await writeFile(
    entry,
    declaration + "export {default as internal} from 'react-native/Libraries/Image/AssetRegistry';",
  );
  await assert.rejects(buildPlugin(entry), /宿主未公开此共享模块/);
});

test('构建目录输出可验签完整包并按 preinstall 声明选择默认插件', async (t) => {
  const directory = await fixture(t);
  await writeFile(path.join(directory, 'plugin.ts'), declaration + 'export function apply() {}');
  await writeFile(
    path.join(directory, 'optional.ts'),
    declaration.replace('test.ui', 'test.optional') + 'export function apply() {}',
  );
  await writeFile(
    path.join(directory, 'catalog.json'),
    JSON.stringify([
      {id: 'test.ui', source: 'plugin.ts'},
      {id: 'test.optional', source: 'optional.ts', preinstall: false},
    ]),
  );
  const pair = generateKeyPairSync('rsa', {modulusLength: 2048});
  await writeFile(
    path.join(directory, 'key.pem'),
    pair.privateKey.export({format: 'pem', type: 'pkcs8'}),
    {mode: 0o600},
  );
  await promisify(execFile)(
    process.execPath,
    [
      fileURLToPath(new URL('./build-plugins.mjs', import.meta.url)),
      'catalog.json',
      'assets',
      'key.pem',
    ],
    {cwd: directory},
  );
  const output = path.join(directory, 'assets', 'plugins-v3');
  assert.deepEqual(JSON.parse(await readFile(path.join(output, 'defaults.json'), 'utf8')), [
    'test.ui',
  ]);
  assert.equal(JSON.parse(await readFile(path.join(output, 'catalog.json'), 'utf8')).length, 2);
  const envelope = JSON.parse(await readFile(path.join(output, 'test.ui.orp'), 'utf8'));
  const payload = Buffer.from(envelope.payload, 'base64');
  const publicKey = createPublicKey({
    key: Buffer.from(envelope.publicKey, 'base64'),
    type: 'spki',
    format: 'der',
  });
  assert.equal(
    verify('sha256', payload, publicKey, Buffer.from(envelope.signature, 'base64')),
    true,
  );
  assert.equal(JSON.parse(payload.toString()).manifest.id, 'test.ui');
});

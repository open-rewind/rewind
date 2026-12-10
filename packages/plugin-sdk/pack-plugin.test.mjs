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
import ts from 'typescript';
import {buildPlugin} from './pack-plugin.mjs';

const declaration =
  "export const manifest = {id:'test.ui',name:'测试界面',version:'1.0.0',apiVersion:1} as const;";

async function fixture(t) {
  const directory = await mkdtemp(path.join(tmpdir(), 'rewind-plugin-v1-'));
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
  assert.equal(manifest.apiVersion, 1);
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
  await writeFile(entry, declaration.replace('apiVersion:1', 'apiVersion:2'));
  await assert.rejects(buildPlugin(entry), /apiVersion: 1/);
  await writeFile(
    entry,
    declaration + "export {default as internal} from 'react-native/Libraries/Image/AssetRegistry';",
  );
  await assert.rejects(buildPlugin(entry), /宿主未公开此共享模块/);
});

test('ESM 插件读取共享原生模块的默认与具名导出', async (t) => {
  const directory = await fixture(t);
  await writeFile(path.join(directory, 'package.json'), '{"type":"module"}');
  const entry = path.join(directory, 'plugin.ts');
  await writeFile(
    entry,
    declaration +
      `
    import createIconSet from 'react-native-vector-icons/lib/create-icon-set';
    import WebView, {WebView as NamedView} from 'react-native-webview';
    export function apply() { return [createIconSet(), WebView, NamedView]; }
  `,
  );
  const {code} = await buildPlugin(entry);
  const view = {};
  const shared = {
    'react-native-vector-icons/lib/create-icon-set': {__esModule: true, default: () => 'icon'},
    'react-native-webview': {__esModule: true, default: view, WebView: view},
  };
  const module = {exports: {}};
  new Function('require', 'module', 'exports', code)(
    (name) => shared[name],
    module,
    module.exports,
  );
  assert.deepEqual(module.exports.apply(), ['icon', view, view]);
});

test('社区插件引用宿主共享的菜单模块', async (t) => {
  const directory = await fixture(t);
  const entry = path.join(directory, 'plugin.ts');
  await writeFile(
    entry,
    declaration + "export {FloatingSheet} from '@openrewind/core/ui'; export function apply() {}",
  );
  const {code} = await buildPlugin(entry);
  assert.match(code, /require\("@openrewind\/core\/ui"\)/);
});

test('在线音源包使用原生弹层菜单', async () => {
  const entries = ['netease/index.ts', 'qqmusic/index.ts'];
  const packages = await Promise.all(
    entries.map((entry) =>
      buildPlugin(fileURLToPath(new URL(`../../plugins/${entry}`, import.meta.url))),
    ),
  );
  for (const {manifest, code} of packages) {
    assert.ok(!code.includes('react-native-popup-menu'), manifest.id);
  }
});

test('独立包降级块级绑定，保留导出、共享模块属性和循环闭包', async (t) => {
  const directory = await fixture(t);
  const entry = path.join(directory, 'plugin.ts');
  await writeFile(
    entry,
    `
    import * as schema from 'zod';
    ${declaration}
    export const name = 'test-closures';
    export const inject = ['ui'];
    export let revision = 0;
    export function apply() {
      revision++;
      const callbacks = [];
      for (let index = 0; index < 3; index++) {
        const value = 'item' + index;
        callbacks.push(() => [index, value]);
      }
      return {
        values: callbacks.map(callback => callback()),
        shared: [schema.first, schema.second],
      };
    }
  `,
  );
  const {manifest, code} = await buildPlugin(entry);
  // Hermes 的动态编译默认不为循环中的 let/const 创建逐轮绑定。
  const source = ts.createSourceFile('plugin.js', code, ts.ScriptTarget.Latest, true);
  function inspect(node) {
    if (ts.isVariableDeclarationList(node)) {
      assert.equal(node.flags & ts.NodeFlags.BlockScoped, 0, node.getText(source));
    }
    ts.forEachChild(node, inspect);
  }
  inspect(source);
  const shared = {first: {}, second: {}};
  const module = {exports: {}};
  new Function('require', 'module', 'exports', code)(
    (name) => {
      assert.equal(name, 'zod');
      return shared;
    },
    module,
    module.exports,
  );
  assert.equal(typeof module.exports.apply, 'function');
  assert.deepEqual(module.exports.manifest, {...manifest});
  assert.deepEqual(module.exports.inject, ['ui']);
  assert.equal(module.exports.name, 'test-closures');
  assert.equal(module.exports.revision, 0);
  const result = module.exports.apply();
  assert.deepEqual(result.values, [
    [0, 'item0'],
    [1, 'item1'],
    [2, 'item2'],
  ]);
  assert.equal(result.shared[0], shared.first);
  assert.equal(result.shared[1], shared.second);
  assert.equal(module.exports.revision, 1);
});

test('降级 Hermes 不支持的异步生成器并保留迭代语义', async (t) => {
  const directory = await fixture(t);
  const entry = path.join(directory, 'plugin.ts');
  await writeFile(
    entry,
    declaration +
      `
    async function* values() { yield await Promise.resolve(1); yield 2; }
    export async function apply() {
      const result = [];
      for await (const value of values()) result.push(value);
      return result;
    }
  `,
  );
  const {code} = await buildPlugin(entry);
  assert.doesNotMatch(code, /async function\s*\*|for\s+await/);
  const module = {exports: {}};
  new Function('module', 'exports', code)(module, module.exports);
  assert.deepEqual(await module.exports.apply(), [1, 2]);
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
  const output = path.join(directory, 'assets', 'plugins-v1');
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

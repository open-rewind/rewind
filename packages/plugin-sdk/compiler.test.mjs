// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
import {inspectSource} from './compiler.mjs';

test('只读取静态声明，拒绝表达式、重复字段及重复导出', () => {
  const declaration = 'export const manifest = ';
  assert.equal(inspectSource(ts, 'throw new Error();' + declaration + '{id:"a"}').id, 'a');
  for (const value of [
    'fn()',
    '{...data}',
    '{id:"a",id:"b"}',
    '{["id"]:"a"}',
    '{}; ' + declaration + '{}',
  ]) {
    assert.throws(() => inspectSource(ts, declaration + value));
  }
});

test('TSX 插件允许运行时依赖，静态读取 as const 和 satisfies 声明', () => {
  const source = `
    import {Text} from 'react-native';
    export const manifest = {
      id: 'example.hello', name: '示例', version: '1.0.0', apiVersion: 1,
    } as const satisfies Record<string, unknown>;
    export function apply() { return <Text>示例页面</Text>; }
  `;
  assert.deepEqual(
    {...inspectSource(ts, source, 'plugin.tsx')},
    {
      id: 'example.hello',
      name: '示例',
      version: '1.0.0',
      apiVersion: 1,
    },
  );
});

test('声明必须为唯一导出的 const，并拒绝语法错误', () => {
  for (const source of [
    'const manifest = {};',
    'export let manifest = {};',
    'export const manifest = {',
  ]) {
    assert.throws(() => inspectSource(ts, source));
  }
});

test('官方插件清单固定为 1.0.0 和 API v1', async () => {
  const composition = new URL('../../plugins/composition.json', import.meta.url);
  const plugins = JSON.parse(await readFile(composition, 'utf8'));
  for (const {id, source} of plugins) {
    const entry = await readFile(new URL(source, composition), 'utf8');
    const manifest = inspectSource(ts, entry, source);
    assert.equal(manifest.version, '1.0.0', id);
    assert.equal(manifest.apiVersion, 1, id);
  }
});

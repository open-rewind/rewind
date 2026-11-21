// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
import {compileSource, inspectSource} from './compiler.mjs';

test('只读取静态声明，拒绝表达式、重复字段及重复导出', () => {
  const declaration = 'export const manifest = ';
  assert.equal(inspectSource(ts, 'throw new Error();' + declaration + '{id:"a"}', true).id, 'a');
  for (const value of [
    'fn()',
    '{...data}',
    '{id:"a",id:"b"}',
    '{["id"]:"a"}',
    '{}; ' + declaration + '{}',
  ]) {
    assert.throws(() => inspectSource(ts, declaration + value, true));
  }
});

test('单文件模式拒绝运行时导入，模板可在构建时解析依赖', async () => {
  const source = await readFile(
    new URL('../../templates/music-source/source.ts', import.meta.url),
    'utf8',
  );
  const compiled = compileSource(ts, source);
  assert.equal(compiled.manifest.id, 'org.openrewind.media-sample');
  assert.doesNotMatch(compiled.code, /require\(/);
  const dependency = 'import "dependency";\n' + source;
  assert.throws(() => compileSource(ts, dependency), /import type/);
  assert.deepEqual(inspectSource(ts, dependency, false), compiled.manifest);
});
